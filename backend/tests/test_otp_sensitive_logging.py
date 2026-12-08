import asyncio

import httpx
import pytest

from app.core.config import settings
from app.services import otp_service, sms_service


def _capture_sms_logger(monkeypatch):
    calls = []

    def capture(*args, **kwargs):
        calls.append((args, kwargs))

    for method in ("info", "warning", "error"):
        monkeypatch.setattr(sms_service.logger, method, capture)

    return calls


def _assert_no_sensitive_values(calls, *sensitive_values):
    logged_text = repr(calls)
    for value in sensitive_values:
        assert value not in logged_text


def test_mock_otp_storage_and_verification_do_not_print_sensitive_values(
    monkeypatch, capsys
):
    phone = "9812345678"
    code = "739201"

    monkeypatch.setattr(settings, "OTP_MODE", "mock")
    monkeypatch.setattr(otp_service, "_memory_codes", {})
    monkeypatch.setattr(otp_service, "_memory_attempts", {})
    monkeypatch.setattr(otp_service, "_memory_cooldowns", {})

    async def exercise_otp_service():
        await otp_service.store_otp(phone, code)

        incorrect, reason = await otp_service.verify_otp(phone, "000000")
        assert not incorrect
        assert reason == "incorrect"

        correct, reason = await otp_service.verify_otp(phone, code)
        assert correct
        assert reason == ""

    asyncio.run(exercise_otp_service())

    output = capsys.readouterr()
    assert phone not in output.out
    assert code not in output.out
    assert phone not in output.err
    assert code not in output.err


@pytest.mark.parametrize("mode", ["mock", "unrecognized-test-mode"])
def test_mock_and_unknown_mode_sms_logs_omit_phone_otp_and_message(
    monkeypatch, capsys, mode
):
    phone = "9812345678"
    code = "739201"
    calls = _capture_sms_logger(monkeypatch)
    monkeypatch.setattr(settings, "OTP_MODE", mode)

    asyncio.run(sms_service.send_otp_sms(phone, code))

    _assert_no_sensitive_values(calls, phone, code, "verification code is 739201")
    output = capsys.readouterr()
    assert phone not in output.out
    assert code not in output.out
    assert phone not in output.err
    assert code not in output.err


class _FakeResponse:
    def __init__(self, *, data=None, error=None):
        self._data = data or {}
        self._error = error

    def raise_for_status(self):
        if self._error is not None:
            raise self._error

    def json(self):
        return self._data


class _FakeAsyncClient:
    def __init__(self, response, request_error=None, **_kwargs):
        self.response = response
        self.request_error = request_error

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_args):
        return False

    async def get(self, *_args, **_kwargs):
        if self.request_error is not None:
            raise self.request_error
        return self.response

    async def post(self, *_args, **_kwargs):
        if self.request_error is not None:
            raise self.request_error
        return self.response


@pytest.mark.parametrize(
    ("provider", "outcome"),
    [
        ("sparrow", "success"),
        ("sparrow", "rejected"),
        ("sparrow", "request_error"),
        ("twilio", "success"),
        ("twilio", "request_error"),
    ],
)
def test_provider_sms_logs_omit_phone_otp_response_and_exception_data(
    monkeypatch, capsys, provider, outcome
):
    phone = "9812345678"
    code = "739201"
    response_sentinel = "PRIVATE_PROVIDER_RESPONSE_42"
    exception_sentinel = "PRIVATE_PROVIDER_EXCEPTION_84"
    calls = _capture_sms_logger(monkeypatch)

    monkeypatch.setattr(settings, "OTP_MODE", provider)
    if provider == "sparrow":
        monkeypatch.setattr(settings, "SPARROW_SMS_TOKEN", "test-token")
        monkeypatch.setattr(settings, "SPARROW_SMS_FROM", "test-sender")
    else:
        monkeypatch.setattr(settings, "TWILIO_ACCOUNT_SID", "test-account")
        monkeypatch.setattr(settings, "TWILIO_AUTH_TOKEN", "test-auth")
        monkeypatch.setattr(settings, "TWILIO_FROM_NUMBER", "+15550000000")

    request_error = None
    if outcome == "success":
        response = _FakeResponse(
            data=(
                {"response_code": 200}
                if provider == "sparrow"
                else {"sid": "TEST-MESSAGE-ID"}
            )
        )
    elif outcome == "rejected":
        response = _FakeResponse(
            data={
                "response_code": 500,
                "response": response_sentinel,
            }
        )
    else:
        response = _FakeResponse()
        request_error = httpx.RequestError(
            exception_sentinel,
            request=httpx.Request("GET", "https://provider.invalid/test"),
        )

    monkeypatch.setattr(
        sms_service.httpx,
        "AsyncClient",
        lambda *args, **kwargs: _FakeAsyncClient(
            response,
            request_error=request_error,
            **kwargs,
        ),
    )

    if outcome in {"rejected", "request_error"}:
        with pytest.raises(sms_service.SMSDeliveryError) as error:
            asyncio.run(sms_service.send_otp_sms(phone, code))
        assert response_sentinel not in str(error.value)
        assert exception_sentinel not in str(error.value)
        if outcome == "request_error":
            assert error.value.__suppress_context__
    else:
        asyncio.run(sms_service.send_otp_sms(phone, code))

    _assert_no_sensitive_values(
        calls,
        phone,
        code,
        "Your Jhyaap Station verification code is 739201",
        response_sentinel,
        exception_sentinel,
    )
    output = capsys.readouterr()
    for value in (phone, code, response_sentinel, exception_sentinel):
        assert value not in output.out
        assert value not in output.err
