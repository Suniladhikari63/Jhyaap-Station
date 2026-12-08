from fastapi import APIRouter, HTTPException, status, Request
import uuid
from datetime import datetime, timedelta
import logging

from app.core.config import settings
from app.core.security import create_access_token, verify_password, get_password_hash
from app.db.database import fetch_rider_by_phone, get_connection, is_postgres
from app.models.auth import (
    RequestOTPPayload,
    RequestOTPResponse,
    VerifyOTPPayload,
    VerifyOTPResponse,
    RiderLogin,
    RiderLoginResponse,
    RiderResponse,
    AdminLogin,
    AdminLoginResponse,
    PasswordResetRequest,
    PasswordResetVerify,
    PasswordResetResponse,
)
from app.services import otp_service
from app.services.sms_service import SMSDeliveryError, send_otp_sms
from app.middleware.rate_limiter import limiter, get_rate_limit

router = APIRouter(prefix="/auth", tags=["auth"])
logger = logging.getLogger(__name__)


async def check_monthly_user_limit() -> bool:
    """Check if monthly user limit has been reached"""
    try:
        from app.db.supabase_client import get_supabase_client
        supabase = get_supabase_client()
        
        # Get current month start
        now = datetime.now()
        month_start = datetime(now.year, now.month, 1).isoformat()
        
        # Count users created this month
        result = supabase.table("customers").select("id", count="exact").gte("created_at", month_start).execute()
        
        monthly_count = result.count if hasattr(result, 'count') else len(result.data)
        return monthly_count < settings.MAX_MONTHLY_USERS
    except Exception as error:
        logger.error("Monthly user limit could not be checked (%s).", type(error).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Registration is temporarily unavailable. Please try again.",
        ) from error


@router.post("/request-otp", response_model=RequestOTPResponse)
@limiter.limit(get_rate_limit("auth"))
async def request_otp(request: Request, payload: RequestOTPPayload):
    phone = payload.phone_number

    if await otp_service.is_on_cooldown(phone):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Please wait before requesting another code.",
        )

    code = otp_service.generate_otp_code()
    await otp_service.store_otp(phone, code)

    try:
        await send_otp_sms(phone, code)
    except SMSDeliveryError:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not send verification code. Please try again shortly.",
        )

    return RequestOTPResponse(
        message="Verification code sent.",
        # Only leaks the code in mock mode - never in real sparrow/production mode
        debug_otp_code=code if settings.OTP_MODE == "mock" else None,
    )


@router.post("/verify-otp", response_model=VerifyOTPResponse)
@limiter.limit(get_rate_limit("auth"))
async def verify_otp(request: Request, payload: VerifyOTPPayload):
    success, reason = await otp_service.verify_otp(payload.phone_number, payload.otp_code)

    if not success:
        messages = {
            "expired_or_not_found": "Code expired or not found. Please request a new one.",
            "too_many_attempts": "Too many incorrect attempts. Please request a new code.",
            "incorrect": "Incorrect verification code.",
        }
        error_detail = messages.get(reason, "Verification failed.")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=error_detail,
        )

    # Check if customer exists in Supabase, create if new
    try:
        from app.db.supabase_client import get_supabase_client
        supabase = get_supabase_client()
        
        # Check for existing customer
        existing_customer = supabase.table("customers").select("*").eq("phone_number", payload.phone_number).execute()
        
        if existing_customer.data:
            # Customer exists
            customer = existing_customer.data[0]
            is_new_user = False
            customer_id = customer["id"]
        else:
            # Check monthly user limit before creating new customer
            if not await check_monthly_user_limit():
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=f"Monthly user limit of {settings.MAX_MONTHLY_USERS} has been reached. Please try again next month."
                )
            
            # Create new customer - will complete profile later
            customer_id = str(uuid.uuid4())
            new_customer = {
                "id": customer_id,
                "name": "Customer",  # Will be updated during profile completion
                "phone_number": payload.phone_number,
                "password_hash": "",  # Will be set during profile completion
            }
            supabase.table("customers").insert(new_customer).execute()
            is_new_user = True

        token = create_access_token(subject=customer_id, token_type="customer")
        return VerifyOTPResponse(access_token=token, customer_id=customer_id, is_new_user=is_new_user)
    except HTTPException:
        raise
    except Exception as error:
        logger.error("Supabase customer verification failed (%s).", type(error).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Customer verification is temporarily unavailable. Please try again.",
        ) from error



def fetch_admin_by_email(email: str):
    conn = get_connection()
    cursor = conn.cursor()
    try:
        placeholder = "%s" if is_postgres(conn) else "?"
        cursor.execute(f"SELECT * FROM admin_users WHERE lower(email) = lower({placeholder})", (email.strip(),))
        row = cursor.fetchone()
        if not row:
            return None
        if isinstance(row, dict):
            return dict(row)
        columns = [column[0] for column in cursor.description]
        return dict(zip(columns, row))
    finally:
        cursor.close()
        conn.close()


@router.post("/admin-login", response_model=AdminLoginResponse)
@limiter.limit(get_rate_limit("auth"))
def admin_login(request: Request, payload: AdminLogin):
    admin = fetch_admin_by_email(payload.email)
    if not admin or not admin.get("is_active", True):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid admin email or password.")
    if not verify_password(payload.password, admin.get("password_hash") or ""):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid admin email or password.")
    if admin.get("role") not in {
        "super_admin", "admin", "owner", "order_manager", "inventory_manager",
        "marketing_manager", "delivery_coordinator", "finance_manager", "customer_support",
    }:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin role is not configured.")
    token = create_access_token(subject=admin["id"], token_type="admin")
    admin.pop("password_hash", None)
    return {"access_token": token, "token_type": "bearer", "admin": admin}
@router.post("/rider-login", response_model=RiderLoginResponse)
@limiter.limit(get_rate_limit("auth"))
async def rider_login(request: Request, payload: RiderLogin):
    """
    Rider credential-based authentication.
    Validates phone number and password against rider_credentials table.
    Returns JWT token and rider profile.
    Rate limited to 5 requests per minute to prevent brute force attacks.
    """
    # Match the canonical number and common stored country/local prefixes.
    phone_number = payload.phone_number.strip()
    try:
        phone_candidates = (
            phone_number,
            f"+977{phone_number}",
            f"977{phone_number}",
            f"0{phone_number}",
        )
        rider = None
        for candidate in phone_candidates:
            rider = fetch_rider_by_phone(candidate)
            if rider:
                break
    except Exception as error:
        print("Rider login credential lookup failed.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Rider login is temporarily unavailable. Please try again.",
        ) from error
    
    if not rider:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid phone number or password."
        )
    
    # Check if rider is active
    if rider.get("status") != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Rider account is {rider.get('status')}. Please contact admin."
        )
    
    # Verify password
    if not verify_password(payload.password, rider.get("password_hash", "")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid phone number or password."
        )
    
    # Create JWT token
    token = create_access_token(subject=rider["id"], token_type="rider")
    
    # Return rider data without password hash
    rider_response = RiderResponse(
        id=rider["id"],
        phone_number=rider["phone_number"],
        name=rider.get("name"),
        vehicle_type=rider.get("vehicle_type"),
        vehicle_number=rider.get("vehicle_number"),
        rating=rider.get("rating"),
        review_count=rider.get("review_count") or 0,
        status=rider["status"],
        is_available=rider.get("is_available", True),
        total_earnings=rider.get("total_earnings", 0)
    )
    
    return RiderLoginResponse(
        access_token=token,
        token_type="bearer",
        rider=rider_response
    )


@router.post("/password-reset-request", response_model=RequestOTPResponse)
async def password_reset_request(payload: PasswordResetRequest):
    """Request OTP for password reset"""
    phone = payload.phone_number

    # Check if customer exists
    try:
        from app.db.supabase_client import get_supabase_client
        supabase = get_supabase_client()
        
        existing_customer = supabase.table("customers").select("*").eq("phone_number", phone).execute()
        
        if not existing_customer.data:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No account found with this phone number."
            )
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to verify account."
        )

    if await otp_service.is_on_cooldown(phone):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Please wait before requesting another code.",
        )

    code = otp_service.generate_otp_code()
    await otp_service.store_otp(phone, code)

    try:
        await send_otp_sms(phone, code)
    except SMSDeliveryError:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not send verification code. Please try again shortly.",
        )

    return RequestOTPResponse(
        message="Password reset code sent.",
        debug_otp_code=code if settings.OTP_MODE == "mock" else None,
    )


@router.post("/password-reset-verify", response_model=PasswordResetResponse)
async def password_reset_verify(payload: PasswordResetVerify):
    """Verify OTP and reset password"""
    success, reason = await otp_service.verify_otp(payload.phone_number, payload.otp_code)

    if not success:
        messages = {
            "expired_or_not_found": "Code expired or not found. Please request a new one.",
            "too_many_attempts": "Too many incorrect attempts. Please request a new code.",
            "incorrect": "Incorrect verification code.",
        }
        error_detail = messages.get(reason, "Verification failed.")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=error_detail,
        )

    # Update customer password
    try:
        from app.db.supabase_client import get_supabase_client
        supabase = get_supabase_client()
        
        # Find customer by phone number
        existing_customer = supabase.table("customers").select("*").eq("phone_number", payload.phone_number).execute()
        
        if not existing_customer.data:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No account found with this phone number."
            )
        
        customer = existing_customer.data[0]
        customer_id = customer["id"]
        
        # Update password
        new_password_hash = get_password_hash(payload.new_password)
        supabase.table("customers").update({"password_hash": new_password_hash}).eq("id", customer_id).execute()
        
        return PasswordResetResponse(
            message="Password reset successful. You can now login with your new password.",
            success=True
        )
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to reset password. Please try again."
        )
