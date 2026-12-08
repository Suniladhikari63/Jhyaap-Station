import asyncio
from io import BytesIO
from pathlib import Path

import pytest
from fastapi import HTTPException, UploadFile
from fastapi.testclient import TestClient
from fastapi.responses import FileResponse
from starlette.datastructures import Headers
from redis.exceptions import RedisError
from starlette.requests import Request

from app import main
from app.api.v1.endpoints import auth, uploads
from app.db import supabase_client
from app.core.config import settings
from app.models.auth import VerifyOTPPayload


def _request() -> Request:
    return Request(
        {
            "type": "http",
            "http_version": "1.1",
            "method": "POST",
            "scheme": "http",
            "path": "/test",
            "raw_path": b"/test",
            "query_string": b"",
            "headers": [],
            "server": ("test", 80),
            "client": ("test", 1234),
            "root_path": "",
        }
    )


def test_monthly_user_limit_fails_closed_when_supabase_is_unavailable(monkeypatch):
    def unavailable_client():
        raise RuntimeError("database unavailable")

    monkeypatch.setattr(supabase_client, "get_supabase_client", unavailable_client)

    with pytest.raises(HTTPException) as error:
        asyncio.run(auth.check_monthly_user_limit())

    assert error.value.status_code == 503


def test_otp_verification_does_not_issue_token_when_customer_store_is_unavailable(
    monkeypatch,
):
    async def verified_otp(_phone_number, _otp_code):
        return True, ""

    def unavailable_client():
        raise RuntimeError("database unavailable")

    monkeypatch.setattr(auth.otp_service, "verify_otp", verified_otp)
    monkeypatch.setattr(supabase_client, "get_supabase_client", unavailable_client)

    with pytest.raises(HTTPException) as error:
        asyncio.run(
            auth.verify_otp(
                _request(),
                VerifyOTPPayload(phone_number="9812345678", otp_code="123456"),
            )
        )

    assert error.value.status_code == 503


def test_health_check_reports_available_dependencies(monkeypatch):
    async def run_database_check(function):
        assert function is main._check_database

    class HealthyRedis:
        async def ping(self):
            return True

    monkeypatch.setattr(main, "run_in_threadpool", run_database_check)
    monkeypatch.setattr(main, "get_redis", lambda: HealthyRedis())

    response = asyncio.run(main.health_check())

    assert response["status"] == "ok"
    assert response["checks"] == {"database": "ok", "redis": "ok"}


def test_root_route_reports_api_running():
    response = TestClient(main.app).get("/")

    assert response.status_code == 200
    assert response.json() == {
        "status": "running",
        "service": settings.APP_NAME,
        "health": "/health",
    }


def test_favicon_route_returns_no_content():
    response = TestClient(main.app).get("/favicon.ico")

    assert response.status_code == 204
    assert response.content == b""


def test_health_check_returns_not_ready_if_a_dependency_is_down(monkeypatch):
    async def unavailable_database(_function):
        raise RuntimeError("database unavailable")

    class UnavailableRedis:
        async def ping(self):
            raise RedisError("redis unavailable")

    monkeypatch.setattr(main, "run_in_threadpool", unavailable_database)
    monkeypatch.setattr(main, "get_redis", lambda: UnavailableRedis())

    with pytest.raises(HTTPException) as error:
        asyncio.run(main.health_check())

    assert error.value.status_code == 503
    assert error.value.detail == {
        "status": "not_ready",
        "checks": {"database": "unavailable", "redis": "unavailable"},
    }


def test_payment_evidence_upload_uses_configured_private_bucket(monkeypatch, tmp_path):
    class FakeBucket:
        def upload(self, path, content, file_options):
            self.uploaded = (path, content, file_options)

    class FakeStorage:
        def __init__(self):
            self.bucket = FakeBucket()

        def from_(self, bucket_name):
            assert bucket_name == "private-payment-evidence-test"
            return self.bucket

    class FakeSupabase:
        def __init__(self):
            self.storage = FakeStorage()

    client = FakeSupabase()
    monkeypatch.setattr(uploads, "get_supabase_client", lambda: client)
    monkeypatch.setattr(settings, "PAYMENT_EVIDENCE_BUCKET", "private-payment-evidence-test")
    monkeypatch.setattr(uploads, "UPLOAD_DIR", str(tmp_path))
    file = UploadFile(
        filename="proof.png",
        file=BytesIO(b"\x89PNG\r\n\x1a\nimage"),
        headers=Headers({"content-type": "image/png"}),
    )

    result = asyncio.run(
        uploads.upload_payment_screenshot(
            _request(),
            file,
            {"customer_id": "customer-1"},
        )
    )

    path, content, options = client.storage.bucket.uploaded
    assert path == result["filename"]
    assert content == b"\x89PNG\r\n\x1a\nimage"
    assert options == {"content-type": "image/png", "upsert": "false"}
    assert result["path"] == f"/api/v1/uploads/payment-screenshot/{path}"
    assert not list(Path(tmp_path).rglob("payment_*"))


def test_payment_evidence_download_requires_authorized_route_and_reads_private_bucket(
    monkeypatch,
):
    class FakeBucket:
        def download(self, filename):
            assert filename == "payment_20261117_131500_1234abcd.png"
            return b"\x89PNG\r\n\x1a\nimage"

    class FakeStorage:
        def from_(self, bucket_name):
            assert bucket_name == settings.PAYMENT_EVIDENCE_BUCKET
            return FakeBucket()

    class FakeSupabase:
        storage = FakeStorage()

    monkeypatch.setattr(uploads, "get_supabase_client", lambda: FakeSupabase())
    response = uploads.get_payment_screenshot(
        _request(),
        "payment_20261117_131500_1234abcd.png",
        {"role": "admin"},
    )

    assert response.body == b"\x89PNG\r\n\x1a\nimage"
    assert response.media_type == "image/png"
    assert response.headers["cache-control"] == "private, no-store"


def test_payment_evidence_upload_returns_service_unavailable_when_storage_is_down(
    monkeypatch,
):
    def unavailable_storage(_filename, _content, _content_type):
        from storage3.exceptions import StorageApiError

        raise StorageApiError("storage unavailable", "ServiceUnavailable", 503)

    monkeypatch.setattr(uploads, "_upload_payment_evidence", unavailable_storage)
    file = UploadFile(
        filename="proof.png",
        file=BytesIO(b"\x89PNG\r\n\x1a\nimage"),
        headers=Headers({"content-type": "image/png"}),
    )

    with pytest.raises(HTTPException) as error:
        asyncio.run(
            uploads.upload_payment_screenshot(
                _request(),
                file,
                {"customer_id": "customer-1"},
            )
        )

    assert error.value.status_code == 503


def test_payment_evidence_download_preserves_existing_local_files(monkeypatch, tmp_path):
    filename = "payment_20261117_131500_1234abcd.png"
    local_file = Path(tmp_path) / "private-payment-evidence" / filename
    local_file.parent.mkdir(parents=True)
    local_file.write_bytes(b"legacy payment evidence")
    monkeypatch.setattr(uploads, "UPLOAD_DIR", str(tmp_path))

    def unexpected_storage_access():
        raise AssertionError("legacy local evidence should remain accessible")

    monkeypatch.setattr(uploads, "get_supabase_client", unexpected_storage_access)
    response = uploads.get_payment_screenshot(
        _request(),
        filename,
        {"role": "admin"},
    )

    assert isinstance(response, FileResponse)
    assert response.path == local_file
    assert response.headers["cache-control"] == "private, no-store"
