import asyncio
import smtplib

import pytest
from fastapi import HTTPException

from app.api.v1.endpoints import customers
from app.core.config import settings
from app.services import email_service, otp_service


def _use_clean_mock_email_otp(monkeypatch):
    monkeypatch.setattr(settings, "OTP_MODE", "mock")
    monkeypatch.setattr(otp_service, "_email_memory_codes", {})
    monkeypatch.setattr(otp_service, "_email_memory_attempts", {})
    monkeypatch.setattr(otp_service, "_email_memory_cooldowns", {})


def test_email_otp_is_single_use_and_limited_by_attempts(monkeypatch):
    _use_clean_mock_email_otp(monkeypatch)
    monkeypatch.setattr(settings, "OTP_MAX_ATTEMPTS", 2)

    async def verify_sequence():
        await otp_service.store_email_otp("Customer@example.com", "123456")
        assert await otp_service.verify_email_otp("customer@example.com", "000000") == (
            False,
            "incorrect",
        )
        assert await otp_service.verify_email_otp("customer@example.com", "000000") == (
            False,
            "incorrect",
        )
        assert await otp_service.verify_email_otp("customer@example.com", "123456") == (
            False,
            "too_many_attempts",
        )
        assert await otp_service.verify_email_otp("customer@example.com", "123456") == (
            False,
            "expired_or_not_found",
        )

    asyncio.run(verify_sequence())


def test_email_otp_expiry_is_enforced(monkeypatch):
    _use_clean_mock_email_otp(monkeypatch)
    email_key = otp_service._email_identifier("customer@example.com")
    otp_service._email_memory_codes[email_key] = ("123456", 0)

    assert asyncio.run(
        otp_service.verify_email_otp("customer@example.com", "123456")
    ) == (False, "expired_or_not_found")


def test_customer_email_otp_uses_configured_smtp_without_leaking_errors(monkeypatch):
    sent_messages = []

    class FakeSMTP:
        def __init__(self, *_args, **_kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def starttls(self):
            pass

        def login(self, username, password):
            assert username == "smtp-user"
            assert password == "smtp-password"

        def send_message(self, message):
            sent_messages.append(message)
            return {}

    monkeypatch.setattr(settings, "SMTP_HOST", "smtp.example.test")
    monkeypatch.setattr(settings, "SMTP_PORT", 587)
    monkeypatch.setattr(settings, "SMTP_USERNAME", "smtp-user")
    monkeypatch.setattr(settings, "SMTP_PASSWORD", "smtp-password")
    monkeypatch.setattr(settings, "SMTP_FROM_EMAIL", "signin@example.test")
    monkeypatch.setattr(settings, "SMTP_USE_TLS", True)
    monkeypatch.setattr(email_service.smtplib, "SMTP", FakeSMTP)

    email_service.send_customer_login_otp("customer@example.test", "123456")

    assert len(sent_messages) == 1
    message = sent_messages[0]
    assert message["To"] == "customer@example.test"
    assert "123456" in message.get_body(preferencelist=("plain",)).get_content()


def test_google_login_requires_verified_matching_audience(monkeypatch):
    claims = {
        "aud": "customer-client-id",
        "iss": "https://accounts.google.com",
        "email_verified": "true",
        "email": "Customer@example.com",
        "name": "Customer",
    }

    class FakeResponse:
        status_code = 200

        def json(self):
            return claims

    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "customer-client-id")
    monkeypatch.setattr(customers.httpx, "get", lambda *_args, **_kwargs: FakeResponse())

    assert customers._verify_google_credential("test-credential") == (
        "customer@example.com",
        "Customer",
    )

    claims["aud"] = "another-client-id"
    with pytest.raises(HTTPException) as error:
        customers._verify_google_credential("test-credential")
    assert error.value.status_code == 401
