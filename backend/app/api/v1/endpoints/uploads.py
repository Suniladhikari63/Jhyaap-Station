import uuid
import os
import re
import logging
from pathlib import Path
from datetime import datetime
from fastapi import APIRouter, UploadFile, File, HTTPException, status as http_status, Depends, Request
from fastapi.responses import FileResponse, Response
from starlette.concurrency import run_in_threadpool
from typing import Optional
import httpx
from storage3.exceptions import StorageApiError
from app.core.config import settings
from app.db.supabase_client import get_supabase_client
from app.middleware.auth import get_current_customer, require_admin_permission, require_any_admin_permission
from app.middleware.rate_limiter import get_rate_limit, limiter

router = APIRouter(prefix="/uploads", tags=["uploads"])
logger = logging.getLogger(__name__)

# Configure upload directory
UPLOAD_DIR = "uploads"
ALLOWED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif"}
MAX_FILE_SIZE = 5 * 1024 * 1024  # 5MB
PAYMENT_SCREENSHOT_PATTERN = re.compile(
    r"payment_\d{8}_\d{6}_[0-9a-f]{8}\.(?:png|jpe?g|gif)",
    re.IGNORECASE,
)

# Ensure upload directory exists
os.makedirs(UPLOAD_DIR, exist_ok=True)


def _upload_payment_evidence(filename: str, content: bytes, content_type: str) -> None:
    get_supabase_client().storage.from_(settings.PAYMENT_EVIDENCE_BUCKET).upload(
        filename,
        content,
        file_options={"content-type": content_type, "upsert": "false"},
    )


@router.post("/payment-screenshot")
@limiter.limit(get_rate_limit("auth"))
async def upload_payment_screenshot(
    request: Request,
    file: UploadFile = File(...),
    customer: dict = Depends(get_current_customer),
):
    """
    Upload a payment screenshot for eSewa or Khalti payment verification.
    Accepts PNG, JPG, JPEG, GIF files up to 5MB.
    Returns the URL/path to the uploaded file.
    """
    # Validate file extension
    file_ext = os.path.splitext(file.filename or "")[1].lower()
    allowed_types = {
        ".png": ("image/png", (b"\x89PNG\r\n\x1a\n",)),
        ".jpg": ("image/jpeg", (b"\xff\xd8\xff",)),
        ".jpeg": ("image/jpeg", (b"\xff\xd8\xff",)),
        ".gif": ("image/gif", (b"GIF87a", b"GIF89a")),
    }
    expected = allowed_types.get(file_ext)
    if not expected or file.content_type != expected[0]:
        raise HTTPException(
            status_code=http_status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid file type. Allowed types: {', '.join(ALLOWED_EXTENSIONS)}"
        )
    
    file_content = await file.read(MAX_FILE_SIZE + 1)
    if len(file_content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=http_status.HTTP_400_BAD_REQUEST,
            detail="File size exceeds 5MB limit"
        )
    if not any(file_content.startswith(signature) for signature in expected[1]):
        raise HTTPException(
            status_code=http_status.HTTP_400_BAD_REQUEST,
            detail="The uploaded file is not a valid image.",
        )
    
    # Generate unique filename
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    unique_id = str(uuid.uuid4())[:8]
    filename = f"payment_{timestamp}_{unique_id}{file_ext}"
    try:
        await run_in_threadpool(
            _upload_payment_evidence,
            filename,
            file_content,
            expected[0],
        )
    except (StorageApiError, httpx.HTTPError, RuntimeError) as error:
        logger.error("Payment evidence upload failed (%s).", type(error).__name__)
        raise HTTPException(
            status_code=http_status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Payment evidence storage is temporarily unavailable.",
        ) from error
    
    evidence_path = f"/api/v1/uploads/payment-screenshot/{filename}"
    return {
        "success": True,
        "filename": filename,
        "path": evidence_path,
        "url": evidence_path,
    }


@router.get("/payment-screenshot/{filename}")
@limiter.limit(get_rate_limit("admin"))
def get_payment_screenshot(
    request: Request,
    filename: str,
    admin: dict = Depends(require_any_admin_permission("payments:write", "orders:read")),
):
    if not PAYMENT_SCREENSHOT_PATTERN.fullmatch(filename):
        raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Payment screenshot not found.")

    content_type = {
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".gif": "image/gif",
    }[Path(filename).suffix.lower()]
    legacy_paths = (
        Path(UPLOAD_DIR) / "private-payment-evidence" / filename,
        Path(UPLOAD_DIR) / filename,
    )
    legacy_path = next((path for path in legacy_paths if path.is_file()), None)
    if legacy_path is not None:
        return FileResponse(
            legacy_path,
            media_type=content_type,
            headers={"Cache-Control": "private, no-store"},
        )

    try:
        content = get_supabase_client().storage.from_(
            settings.PAYMENT_EVIDENCE_BUCKET
        ).download(filename)
    except StorageApiError as error:
        if str(error.status) == "404":
            raise HTTPException(
                status_code=http_status.HTTP_404_NOT_FOUND,
                detail="Payment screenshot not found.",
            ) from error
        logger.error("Payment evidence download failed (%s).", type(error).__name__)
        raise HTTPException(
            status_code=http_status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Payment evidence storage is temporarily unavailable.",
        ) from error
    except (httpx.HTTPError, RuntimeError) as error:
        logger.error("Payment evidence download failed (%s).", type(error).__name__)
        raise HTTPException(
            status_code=http_status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Payment evidence storage is temporarily unavailable.",
        ) from error

    return Response(
        content=content,
        media_type=content_type,
        headers={"Cache-Control": "private, no-store"},
    )


@router.post("/payment-qr")
@limiter.limit(get_rate_limit("admin"))
async def upload_payment_qr(
    request: Request,
    file: UploadFile = File(...),
    admin: dict = Depends(require_admin_permission("payments:write")),
):
    extension = Path(file.filename or "").suffix.lower()
    allowed_types = {
        ".png": ("image/png", b"\x89PNG\r\n\x1a\n"),
        ".jpg": ("image/jpeg", b"\xff\xd8\xff"),
        ".jpeg": ("image/jpeg", b"\xff\xd8\xff"),
        ".webp": ("image/webp", b"RIFF"),
    }
    expected = allowed_types.get(extension)
    if not expected or file.content_type != expected[0]:
        raise HTTPException(
            status_code=http_status.HTTP_400_BAD_REQUEST,
            detail="Upload a PNG, JPEG, or WebP QR image.",
        )
    content = await file.read(MAX_FILE_SIZE + 1)
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(status_code=http_status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="QR image must be 5MB or smaller.")
    if not content.startswith(expected[1]) or (extension == ".webp" and content[8:12] != b"WEBP"):
        raise HTTPException(status_code=http_status.HTTP_400_BAD_REQUEST, detail="The uploaded file is not a valid image.")

    filename = f"payment_qr_{uuid.uuid4().hex}{extension}"
    file_path = Path(UPLOAD_DIR) / filename
    try:
        file_path.parent.mkdir(parents=True, exist_ok=True)
        file_path.write_bytes(content)
    except OSError as error:
        raise HTTPException(status_code=http_status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Unable to save QR image.") from error
    return {"path": f"/uploads/{filename}"}
