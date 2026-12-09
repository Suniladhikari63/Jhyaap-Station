import uuid
import random
import json
import logging
import psycopg2
from typing import Optional
from datetime import datetime, timedelta
from fastapi import APIRouter, HTTPException, status, Request, Depends
from pydantic import BaseModel, EmailStr, Field
from jose import JWTError, jwt
import httpx
from starlette.concurrency import run_in_threadpool

from app.core.security import get_password_hash, verify_password, create_access_token
from app.core.phone import normalize_nepal_phone
from app.core.config import settings
from app.db.database import get_connection, is_postgres
from app.models.customer import (
    CustomerCreate, CustomerLogin, CustomerOTPRequest, CustomerOTPVerify,
    CustomerUpdate, CustomerPasswordChange, CustomerPasswordReset, CustomerProfileComplete, CustomerResponse, CustomerLoginResponse, OTPResponse
)
from app.middleware.rate_limiter import limiter, get_rate_limit
from app.middleware.auth import get_current_customer
from app.middleware.auth import require_admin_permission
from app.services import otp_service
from app.services.email_service import EmailOTPDeliveryError, send_customer_login_otp

router = APIRouter(prefix="/customers", tags=["customers"])
logger = logging.getLogger(__name__)


class CustomerAppDataPayload(BaseModel):
    data: object


class CustomerEmailOTPRequest(BaseModel):
    email: EmailStr


class CustomerEmailOTPVerify(BaseModel):
    email: EmailStr
    otp_code: str = Field(pattern=r"^[0-9]{6}$")


class CustomerGoogleLogin(BaseModel):
    credential: str = Field(min_length=20, max_length=8192)


class CustomerEmailProfile(BaseModel):
    registration_token: str
    name: str = Field(min_length=2, max_length=100)
    phone_number: str = Field(min_length=10, max_length=16)


class CustomerEmailAuthResponse(BaseModel):
    requires_profile: bool
    registration_token: Optional[str] = None
    email: Optional[EmailStr] = None
    name: Optional[str] = None
    access_token: Optional[str] = None
    token_type: str = "bearer"
    customer: Optional[dict] = None


def _row_to_dict(cursor, row) -> dict:
    if isinstance(row, dict):
        return dict(row)
    return dict(zip((column[0] for column in cursor.description), row))


def fetch_customer_by_email(email: str) -> Optional[dict]:
    conn = get_connection()
    cursor = conn.cursor()
    try:
        placeholder = "%s" if is_postgres(conn) else "?"
        cursor.execute(
            f"SELECT * FROM customers WHERE lower(trim(email)) = lower(trim({placeholder})) LIMIT 2",
            (email.strip(),),
        )
        rows = cursor.fetchall()
        if len(rows) > 1:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This email is linked to multiple customer accounts. Please contact support.",
            )
        return _row_to_dict(cursor, rows[0]) if rows else None
    finally:
        cursor.close()
        conn.close()


def _find_customer_by_phone_variants(phone_number: str) -> Optional[dict]:
    digits = normalize_nepal_phone(phone_number)
    candidates = (digits, f"+977{digits}", f"977{digits}", f"0{digits}")
    conn = get_connection()
    cursor = conn.cursor()
    try:
        placeholder = "%s" if is_postgres(conn) else "?"
        placeholders = ", ".join([placeholder] * len(candidates))
        cursor.execute(
            f"SELECT * FROM customers WHERE phone_number IN ({placeholders}) LIMIT 1",
            candidates,
        )
        row = cursor.fetchone()
        return _row_to_dict(cursor, row) if row else None
    finally:
        cursor.close()
        conn.close()


def _customer_auth_result(email: str, name: str = "") -> dict:
    customer = fetch_customer_by_email(email)
    if not customer:
        return {
            "requires_profile": True,
            "registration_token": create_access_token(email, token_type="customer_registration"),
            "email": email,
            "name": name,
        }
    if not customer.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Customer account is deactivated.",
        )
    customer.pop("password_hash", None)
    return {
        "requires_profile": False,
        "access_token": create_access_token(customer["id"], token_type="customer"),
        "customer": customer,
    }


def _verify_google_credential(credential: str) -> tuple[str, str]:
    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google sign-in is not configured.",
        )
    try:
        response = httpx.get(
            "https://oauth2.googleapis.com/tokeninfo",
            params={"id_token": credential},
            timeout=5.0,
        )
    except httpx.RequestError as error:
        logger.warning("Google sign-in verification service is unavailable.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google sign-in is temporarily unavailable.",
        ) from error
    if response.status_code != 200:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google sign-in could not be verified.",
        )
    try:
        claims = response.json()
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google sign-in could not be verified.",
        ) from error
    if (
        claims.get("aud") != settings.GOOGLE_CLIENT_ID
        or claims.get("iss") not in {"accounts.google.com", "https://accounts.google.com"}
        or str(claims.get("email_verified", "")).lower() != "true"
        or not claims.get("email")
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google sign-in could not be verified.",
        )
    return claims["email"].strip().lower(), claims.get("name", "").strip()


CUSTOMER_APP_DATA_DEFAULTS = {
    "cart": [],
    "addresses": [],
    "reviews": [],
    "hidden_order_ids": [],
}


@router.get("/me/app-data/{data_key}")
@limiter.limit(get_rate_limit("general"))
def get_customer_app_data(
    request: Request,
    data_key: str,
    current_customer: dict = Depends(get_current_customer),
):
    if data_key not in CUSTOMER_APP_DATA_DEFAULTS:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer data collection not found.")
    conn = get_connection()
    cursor = conn.cursor()
    try:
        placeholder = "%s" if is_postgres(conn) else "?"
        cursor.execute(
            f"SELECT payload FROM customer_app_data WHERE customer_id = {placeholder} AND data_key = {placeholder}",
            (current_customer["customer_id"], data_key),
        )
        row = cursor.fetchone()
        if not row:
            return {"data": CUSTOMER_APP_DATA_DEFAULTS[data_key], "exists": False}
        payload = row[0] if not isinstance(row, dict) else row["payload"]
        return {"data": json.loads(payload), "exists": True}
    finally:
        cursor.close()
        conn.close()


@router.put("/me/app-data/{data_key}")
@limiter.limit(get_rate_limit("general"))
def put_customer_app_data(
    request: Request,
    data_key: str,
    payload: CustomerAppDataPayload,
    current_customer: dict = Depends(get_current_customer),
):
    if data_key not in CUSTOMER_APP_DATA_DEFAULTS:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer data collection not found.")
    serialized = json.dumps(payload.data, separators=(",", ":"))
    if len(serialized) > 1_000_000:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="Customer data payload is too large.")
    conn = get_connection()
    cursor = conn.cursor()
    try:
        if is_postgres(conn):
            cursor.execute(
                """INSERT INTO customer_app_data (customer_id, data_key, payload, updated_at)
                   VALUES (%s, %s, %s, CURRENT_TIMESTAMP)
                   ON CONFLICT (customer_id, data_key) DO UPDATE
                   SET payload = EXCLUDED.payload, updated_at = CURRENT_TIMESTAMP""",
                (current_customer["customer_id"], data_key, serialized),
            )
        else:
            cursor.execute(
                "INSERT OR REPLACE INTO customer_app_data (customer_id, data_key, payload, updated_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP)",
                (current_customer["customer_id"], data_key, serialized),
            )
        conn.commit()
        return {"data": payload.data}
    finally:
        cursor.close()
        conn.close()


@router.get("/me/loyalty")
@limiter.limit(get_rate_limit("general"))
def get_customer_loyalty_balance(request: Request, current_customer: dict = Depends(get_current_customer)):
    conn = get_connection()
    cursor = conn.cursor()
    try:
        placeholder = "%s" if is_postgres(conn) else "?"
        if is_postgres(conn):
            cursor.execute(
                "INSERT INTO customer_loyalty_accounts (customer_id, points) VALUES (%s, 0) ON CONFLICT (customer_id) DO NOTHING",
                (current_customer["customer_id"],),
            )
        else:
            cursor.execute(
                "INSERT OR IGNORE INTO customer_loyalty_accounts (customer_id, points) VALUES (?, 0)",
                (current_customer["customer_id"],),
            )
        cursor.execute(
            f"SELECT points FROM customer_loyalty_accounts WHERE customer_id = {placeholder}",
            (current_customer["customer_id"],),
        )
        row = cursor.fetchone()
        cursor.execute(
            f"""SELECT id, transaction_type, points, order_id, created_at
                FROM customer_loyalty_transactions
                WHERE customer_id = {placeholder}
                ORDER BY created_at DESC LIMIT 50""",
            (current_customer["customer_id"],),
        )
        transactions = cursor.fetchall()
        formatted_transactions = []
        for transaction in transactions:
            if isinstance(transaction, dict):
                transaction_id = transaction["id"]
                transaction_type = transaction["transaction_type"]
                points = int(transaction["points"])
                order_id = transaction["order_id"]
                created_at = transaction["created_at"]
            else:
                transaction_id, transaction_type, points, order_id, created_at = transaction
            action = {
                "earn": "Earned from",
                "redeem": "Redeemed on",
                "refund": "Refund from cancelled",
            }.get(transaction_type, "Updated for")
            formatted_transactions.append({
                "id": transaction_id,
                "type": transaction_type,
                "points": points,
                "order_id": order_id,
                "createdAt": created_at,
                "description": f"{action} order {order_id}",
            })
        conn.commit()
        return {
            "points": int(row["points"] if isinstance(row, dict) else row[0]),
            "transactions": formatted_transactions,
        }
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


@router.get("", response_model=list[CustomerResponse])
@limiter.limit(get_rate_limit("admin"))
def list_customers(request: Request, admin: dict = Depends(require_admin_permission("customers:read"))):
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            """SELECT c.id, c.name, c.phone_number, c.email, c.address, c.is_active, c.created_at, c.updated_at,
                      COALESCE(o.total_orders, 0) AS total_orders,
                      COALESCE(o.total_spent, 0) AS total_spent,
                      o.last_order
               FROM customers c
               LEFT JOIN (
                   SELECT customer_id,
                          COUNT(CASE WHEN status = 'delivered' AND payment_status = 'paid' THEN 1 END) AS total_orders,
                          SUM(CASE WHEN status = 'delivered' AND payment_status = 'paid' THEN total ELSE 0 END) AS total_spent,
                          MAX(CASE WHEN status = 'delivered' AND payment_status = 'paid' THEN created_at END) AS last_order
                   FROM orders
                   GROUP BY customer_id
               ) o ON o.customer_id = c.id
               ORDER BY c.created_at DESC"""
        )
        rows = cursor.fetchall()
        if rows and isinstance(rows[0], dict):
            return [dict(row) for row in rows]
        columns = [col[0] for col in cursor.description]
        return [dict(zip(columns, row)) for row in rows]
    finally:
        cursor.close()
        conn.close()


def generate_otp() -> str:
    """Generate a 6-digit OTP code"""
    return str(random.randint(100000, 999999))


def fetch_customer_by_phone(phone_number: str) -> Optional[dict]:
    """Fetch a customer by phone number"""
    conn = get_connection()
    cursor = conn.cursor()
    
    try:
        if is_postgres(conn):
            cursor.execute(
                "SELECT * FROM customers WHERE phone_number = %s",
                (phone_number,)
            )
        else:
            cursor.execute(
                "SELECT * FROM customers WHERE phone_number = ?",
                (phone_number,)
            )
        
        row = cursor.fetchone()
        if row:
            if isinstance(row, dict):
                return dict(row)
            else:
                # For SQLite, convert to dict
                columns = [col[0] for col in cursor.description]
                return dict(zip(columns, row))
        return None
    finally:
        cursor.close()
        conn.close()


def fetch_customer_by_id(customer_id: str) -> Optional[dict]:
    """Fetch a customer by ID - tries Supabase first, then local database"""
    
    # Try Supabase first
    try:
        from app.db.supabase_client import get_supabase_client
        supabase = get_supabase_client()
        
        result = supabase.table('customers').select('*').eq('id', customer_id).execute()
        if result.data:
            return result.data[0]
    except Exception:
        print("Supabase customer fetch failed; using local database fallback.")
    
    # Fallback to local database
    conn = get_connection()
    cursor = conn.cursor()
    
    try:
        if is_postgres(conn):
            cursor.execute(
                "SELECT * FROM customers WHERE id = %s",
                (customer_id,)
            )
        else:
            cursor.execute(
                "SELECT * FROM customers WHERE id = ?",
                (customer_id,)
            )
        
        row = cursor.fetchone()
        if row:
            if isinstance(row, dict):
                return dict(row)
            else:
                columns = [col[0] for col in cursor.description]
                return dict(zip(columns, row))
        return None
    finally:
        cursor.close()
        conn.close()


def save_customer(customer_data: dict) -> dict:
    """Save a customer to the database - tries Supabase first, then local database"""
    # Try Supabase first
    try:
        from app.db.supabase_client import get_supabase_client
        supabase = get_supabase_client()
        
        # Check if customer exists
        existing = supabase.table('customers').select('id').eq('id', customer_data['id']).execute()
        
        if existing.data:
            # Update
            result = supabase.table('customers').update(customer_data).eq('id', customer_data['id']).execute()
        else:
            # Insert
            result = supabase.table('customers').insert(customer_data).execute()
            
        return result.data[0] if result.data else customer_data
    except Exception:
        print("Supabase customer save failed; using local database fallback.")
    
    # Fallback to local database
    conn = get_connection()
    cursor = conn.cursor()
    
    try:
        if is_postgres(conn):
            cursor.execute("""
                INSERT INTO customers (id, name, phone_number, email, password_hash, address, is_active, created_at, updated_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (phone_number) DO UPDATE SET
                    name = EXCLUDED.name,
                    email = EXCLUDED.email,
                    password_hash = EXCLUDED.password_hash,
                    address = EXCLUDED.address,
                    updated_at = EXCLUDED.updated_at
                RETURNING *
            """, (
                customer_data["id"],
                customer_data["name"],
                customer_data["phone_number"],
                customer_data.get("email"),
                customer_data["password_hash"],
                customer_data.get("address"),
                customer_data.get("is_active", True),
                customer_data["created_at"],
                customer_data["updated_at"]
            ))
        else:
            cursor.execute("""
                INSERT OR REPLACE INTO customers 
                (id, name, phone_number, email, password_hash, address, is_active, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                customer_data["id"],
                customer_data["name"],
                customer_data["phone_number"],
                customer_data.get("email"),
                customer_data["password_hash"],
                customer_data.get("address"),
                customer_data.get("is_active", True),
                customer_data["created_at"],
                customer_data["updated_at"]
            ))
        
        conn.commit()
        
        # Fetch the inserted/updated customer
        return fetch_customer_by_id(customer_data["id"])
    finally:
        cursor.close()
        conn.close()


def save_otp(otp_data: dict) -> dict:
    """Save an OTP code to the database"""
    conn = get_connection()
    cursor = conn.cursor()
    
    try:
        if is_postgres(conn):
            cursor.execute("""
                INSERT INTO otp_codes (id, phone_number, otp_code, expires_at, is_used, created_at)
                VALUES (%s, %s, %s, %s, %s, %s)
            """, (
                otp_data["id"],
                otp_data["phone_number"],
                otp_data["otp_code"],
                otp_data["expires_at"],
                otp_data["is_used"],
                otp_data["created_at"]
            ))
        else:
            cursor.execute("""
                INSERT INTO otp_codes (id, phone_number, otp_code, expires_at, is_used, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
            """, (
                otp_data["id"],
                otp_data["phone_number"],
                otp_data["otp_code"],
                otp_data["expires_at"],
                otp_data["is_used"],
                otp_data["created_at"]
            ))
        
        conn.commit()
        return otp_data
    finally:
        cursor.close()
        conn.close()


def verify_otp_code(phone_number: str, otp_code: str) -> bool:
    """Verify an OTP code"""
    conn = get_connection()
    cursor = conn.cursor()
    
    try:
        if is_postgres(conn):
            cursor.execute("""
                SELECT id, expires_at, is_used 
                FROM otp_codes 
                WHERE phone_number = %s AND otp_code = %s 
                ORDER BY created_at DESC LIMIT 1
            """, (phone_number, otp_code))
        else:
            cursor.execute("""
                SELECT id, expires_at, is_used 
                FROM otp_codes 
                WHERE phone_number = ? AND otp_code = ? 
                ORDER BY created_at DESC LIMIT 1
            """, (phone_number, otp_code))
        
        row = cursor.fetchone()
        if not row:
            return False
        
        if isinstance(row, dict):
            otp_data = dict(row)
        else:
            columns = [col[0] for col in cursor.description]
            otp_data = dict(zip(columns, row))
        
        # Check if OTP is already used
        if otp_data.get("is_used"):
            return False
        
        # Check if OTP is expired
        expires_at = otp_data.get("expires_at")
        if expires_at:
            if isinstance(expires_at, str):
                try:
                    expires_at = datetime.fromisoformat(expires_at)
                except Exception:
                    expires_at = None
            if expires_at and datetime.now() > expires_at:
                return False
        
        # Mark OTP as used
        if is_postgres(conn):
            cursor.execute(
                "UPDATE otp_codes SET is_used = true WHERE id = %s",
                (otp_data["id"],)
            )
        else:
            cursor.execute(
                "UPDATE otp_codes SET is_used = 1 WHERE id = ?",
                (otp_data["id"],)
            )
        
        conn.commit()
        return True
    finally:
        cursor.close()
        conn.close()


@router.post("/register", response_model=CustomerResponse)
@limiter.limit(get_rate_limit("auth"))
def register_customer(request: Request, payload: CustomerCreate):
    """
    Register a new customer.
    Rate limited to 5 requests per minute to prevent abuse.
    """
    # Check if customer with this phone already exists
    existing = fetch_customer_by_phone(payload.phone_number)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Customer with phone number '{payload.phone_number}' already exists."
        )
    
    # Hash the password
    password_hash = get_password_hash(payload.password)
    
    # Create customer data
    now = datetime.now().isoformat()
    customer_data = {
        "id": str(uuid.uuid4()),
        "name": payload.name,
        "phone_number": payload.phone_number,
        "email": payload.email,
        "password_hash": password_hash,
        "address": None,
        "is_active": True,
        "created_at": now,
        "updated_at": now
    }
    
    try:
        saved_customer = save_customer(customer_data)
        # Return without password hash
        saved_customer.pop("password_hash", None)
        return saved_customer
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to register customer: {str(e)}"
        )


@router.post("/login", response_model=CustomerLoginResponse)
@limiter.limit(get_rate_limit("auth"))
def login_customer(request: Request, payload: CustomerLogin):
    """
    Customer credential-based authentication.
    Validates phone number and password against customers table.
    Returns JWT token and customer profile.
    Rate limited to 5 requests per minute to prevent brute force attacks.
    """
    # Fetch customer by phone number
    customer = fetch_customer_by_phone(payload.phone_number)
    
    if not customer:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid phone number or password."
        )
    
    # Check if customer is active
    if not customer.get("is_active"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Customer account is deactivated."
        )
    
    # Verify password
    if not verify_password(payload.password, customer.get("password_hash")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid phone number or password."
        )
    
    # Create JWT token with customer_id as subject
    access_token = create_access_token(customer["id"], token_type="customer")
    
    # Return customer data without password hash
    customer.pop("password_hash", None)
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "customer": customer
    }


@router.post("/otp/request", response_model=OTPResponse)
@limiter.limit(get_rate_limit("auth"))
def request_otp(request: Request, payload: CustomerOTPRequest):
    """
    Request an OTP code for phone number verification.
    In production, this would send an SMS with the OTP code.
    For development, the OTP code is returned in the response.
    Rate limited to 5 requests per minute.
    """
    # Generate OTP
    otp_code = generate_otp()
    
    # Set expiration (5 minutes from now)
    expires_at = datetime.now() + timedelta(minutes=5)
    
    # Save OTP to database
    otp_data = {
        "id": str(uuid.uuid4()),
        "phone_number": payload.phone_number,
        "otp_code": otp_code,
        "expires_at": expires_at,
        "is_used": False,
        "created_at": datetime.now().isoformat()
    }
    
    try:
        save_otp(otp_data)
        
        return OTPResponse(
            message=f"OTP sent to {payload.phone_number}",
            otp_sent=True,
            expires_in=300,
            otp_code=otp_code if settings.APP_ENV == "development" else None
        )
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to send OTP."
        )


@router.post("/otp/verify", response_model=CustomerLoginResponse)
@limiter.limit(get_rate_limit("auth"))
def verify_otp_login(request: Request, payload: CustomerOTPVerify):
    """
    Verify OTP code and authenticate customer.
    If customer doesn't exist, creates a new account.
    Rate limited to 5 requests per minute.
    """
    # Verify OTP
    if not verify_otp_code(payload.phone_number, payload.otp):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired OTP code."
        )
    
    # Check if customer exists
    customer = fetch_customer_by_phone(payload.phone_number)
    
    if not customer:
        # Create new customer with OTP-based authentication
        now = datetime.now().isoformat()
        customer_data = {
            "id": str(uuid.uuid4()),
            "name": "Customer",  # Default name, can be updated later
            "phone_number": payload.phone_number,
            "email": None,
            "password_hash": "",  # No password for OTP-based auth
            "address": None,
            "is_active": True,
            "created_at": now,
            "updated_at": now
        }
        
        try:
            customer = save_customer(customer_data)
        except Exception:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to create customer."
            )
    
    # Check if customer is active
    if not customer.get("is_active"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Customer account is deactivated."
        )
    
    # Create JWT token with customer_id as subject
    access_token = create_access_token(customer["id"], token_type="customer")
    
    # Return customer data without password hash
    customer.pop("password_hash", None)
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "customer": customer
    }


@router.post("/email-otp/request")
@limiter.limit(get_rate_limit("auth"))
async def request_customer_email_otp(request: Request, payload: CustomerEmailOTPRequest):
    email = str(payload.email).strip().lower()
    if await otp_service.is_email_on_cooldown(email):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Please wait before requesting another code.",
        )

    code = otp_service.generate_otp_code()
    await otp_service.store_email_otp(email, code)
    try:
        await run_in_threadpool(send_customer_login_otp, email, code)
    except EmailOTPDeliveryError as error:
        await otp_service.clear_email_otp(email)
        logger.warning("Customer sign-in email could not be delivered.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Email verification is temporarily unavailable. Please try again.",
        ) from error

    return {
        "message": "If this email can be verified, a sign-in code has been sent.",
        "expires_in": settings.OTP_EXPIRE_SECONDS,
    }


@router.post("/email-otp/verify", response_model=CustomerEmailAuthResponse)
@limiter.limit(get_rate_limit("auth"))
async def verify_customer_email_otp(request: Request, payload: CustomerEmailOTPVerify):
    email = str(payload.email).strip().lower()
    verified, reason = await otp_service.verify_email_otp(email, payload.otp_code)
    if not verified:
        messages = {
            "expired_or_not_found": "Code expired or not found. Please request a new one.",
            "too_many_attempts": "Too many incorrect attempts. Please request a new code.",
            "incorrect": "Incorrect verification code.",
        }
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=messages.get(reason, "Verification failed."),
        )
    return _customer_auth_result(email)


@router.post("/google", response_model=CustomerEmailAuthResponse)
@limiter.limit(get_rate_limit("auth"))
def customer_google_login(request: Request, payload: CustomerGoogleLogin):
    email, name = _verify_google_credential(payload.credential)
    return _customer_auth_result(email, name)


@router.post("/email-auth/complete-profile", response_model=CustomerLoginResponse)
@limiter.limit(get_rate_limit("auth"))
def complete_customer_email_profile(request: Request, payload: CustomerEmailProfile):
    try:
        claims = jwt.decode(
            payload.registration_token,
            settings.SECRET_KEY,
            algorithms=["HS256"],
        )
    except JWTError as error:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Your sign-up session expired. Please verify your email again.",
        ) from error
    email = str(claims.get("sub") or "").strip().lower()
    if claims.get("type") != "customer_registration" or not email:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Your sign-up session is invalid. Please verify your email again.",
        )

    try:
        phone_number = normalize_nepal_phone(payload.phone_number)
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(error),
        ) from error

    conn = get_connection()
    cursor = conn.cursor()
    try:
        placeholder = "%s" if is_postgres(conn) else "?"
        if is_postgres(conn):
            cursor.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", (email,))
        cursor.execute(
            f"SELECT * FROM customers WHERE lower(trim(email)) = lower(trim({placeholder})) LIMIT 2",
            (email,),
        )
        email_rows = cursor.fetchall()
        if len(email_rows) > 1:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This email is linked to multiple customer accounts. Please contact support.",
            )
        if email_rows:
            customer = _row_to_dict(cursor, email_rows[0])
            if not customer.get("is_active", True):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Customer account is deactivated.",
                )
            conn.commit()
            customer.pop("password_hash", None)
            return {
                "access_token": create_access_token(customer["id"], token_type="customer"),
                "customer": customer,
            }

        candidates = (phone_number, f"+977{phone_number}", f"977{phone_number}", f"0{phone_number}")
        candidate_placeholders = ", ".join([placeholder] * len(candidates))
        cursor.execute(
            f"SELECT id FROM customers WHERE phone_number IN ({candidate_placeholders}) LIMIT 1",
            candidates,
        )
        if cursor.fetchone():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="That phone number is already linked to another account.",
            )

        now = datetime.now().isoformat()
        customer_id = str(uuid.uuid4())
        cursor.execute(
            f"""INSERT INTO customers
                (id, name, phone_number, email, password_hash, address, is_active, created_at, updated_at)
                VALUES ({', '.join([placeholder] * 9)})
                RETURNING *""",
            (
                customer_id,
                payload.name.strip(),
                phone_number,
                email,
                "",
                None,
                True,
                now,
                now,
            ),
        )
        customer = _row_to_dict(cursor, cursor.fetchone())
        conn.commit()
        customer.pop("password_hash", None)
        return {
            "access_token": create_access_token(customer_id, token_type="customer"),
            "customer": customer,
        }
    except psycopg2.errors.UniqueViolation as error:
        conn.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This email or phone number is already linked to another account.",
        ) from error
    except HTTPException:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


@router.put("/{customer_id}/complete-profile", response_model=CustomerResponse)
@limiter.limit(get_rate_limit("general"))
def complete_customer_profile(
    request: Request,
    customer_id: str,
    payload: CustomerProfileComplete,
    current_customer: dict = Depends(get_current_customer),
):
    if current_customer["customer_id"] != customer_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only update your own profile.")
    
    # Validate password confirmation
    if payload.password != payload.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Passwords do not match."
        )
    
    customer = fetch_customer_by_id(customer_id)
    
    if not customer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found.")
    
    # Update customer data
    customer["name"] = payload.name
    customer["phone_number"] = payload.phone_number  # Phone number re-entry
    # Email is accepted but not used - frontend may still send it
    if hasattr(payload, 'email') and payload.email:
        customer["email"] = payload.email
    customer["password_hash"] = get_password_hash(payload.password)
    customer["updated_at"] = datetime.now().isoformat()
    
    # Ensure required fields exist
    if "address" not in customer:
        customer["address"] = ""
    if "is_active" not in customer:
        customer["is_active"] = True
    if "created_at" not in customer:
        customer["created_at"] = datetime.now().isoformat()
    
    try:
        updated_customer = save_customer(customer)
        updated_customer.pop("password_hash", None)
        return updated_customer
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to complete profile."
        )

@router.put("/{customer_id}/reset-password")
@limiter.limit(get_rate_limit("general"))
def reset_customer_password(
    request: Request,
    customer_id: str,
    payload: CustomerPasswordReset,
    current_customer: dict = Depends(get_current_customer),
):
    """Set a new password after the customer has authenticated with OTP."""
    if current_customer["customer_id"] != customer_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only update your own password.")
    customer = fetch_customer_by_id(customer_id)
    if not customer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found.")
    customer["password_hash"] = get_password_hash(payload.new_password)
    customer["updated_at"] = datetime.now().isoformat()
    save_customer(customer)
    return {"success": True, "message": "Password reset successfully."}
@router.put("/{customer_id}/password")
@limiter.limit(get_rate_limit("general"))
def change_customer_password(
    request: Request,
    customer_id: str,
    payload: CustomerPasswordChange,
    current_customer: dict = Depends(get_current_customer),
):
    if current_customer["customer_id"] != customer_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only update your own password.")
    customer = fetch_customer_by_id(customer_id)
    if not customer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found.")
    if not verify_password(payload.current_password, customer.get("password_hash") or ""):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect.")
    if payload.current_password == payload.new_password:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="New password must be different.")
    customer["password_hash"] = get_password_hash(payload.new_password)
    customer["updated_at"] = datetime.now().isoformat()
    save_customer(customer)
    return {"success": True, "message": "Password updated successfully."}

@router.delete("/{customer_id}")
@limiter.limit(get_rate_limit("general"))
def delete_customer_account(
    request: Request,
    customer_id: str,
    current_customer: dict = Depends(get_current_customer),
):
    """Remove customer personal data while preserving order records for accounting."""
    if current_customer["customer_id"] != customer_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only delete your own account.")
    conn = get_connection()
    cursor = conn.cursor()
    placeholder = "%s" if is_postgres(conn) else "?"
    try:
        cursor.execute(f"SELECT id FROM customers WHERE id = {placeholder}", (customer_id,))
        if not cursor.fetchone():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found.")
        # Keep order history, but remove personal data and dependent private records.
        for table, column in (("customer_addresses", "customer_id"), ("notifications", "user_id"), ("loyalty_accounts", "customer_id"), ("loyalty_transactions", "customer_id"), ("product_reviews", "customer_id"), ("chatbot_conversations", "customer_id")):
            try:
                cursor.execute(f"DELETE FROM {table} WHERE {column} = {placeholder}", (customer_id,))
            except Exception:
                conn.rollback()
        cursor.execute(
            f"UPDATE customers SET name = {placeholder}, phone_number = {placeholder}, email = NULL, password_hash = {placeholder}, address = NULL, is_active = {placeholder}, updated_at = CURRENT_TIMESTAMP WHERE id = {placeholder}",
            ("Deleted Customer", f"deleted-{customer_id}", "", False, customer_id),
        )
        conn.commit()
        return {"success": True, "message": "Customer account deleted."}
    except HTTPException:
        conn.rollback()
        raise
    except Exception as exc:
        conn.rollback()
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Failed to delete customer account: {exc}")
    finally:
        cursor.close()
        conn.close()
@router.get("/{customer_id}", response_model=CustomerResponse)
@limiter.limit(get_rate_limit("general"))
def get_customer(request: Request, customer_id: str, admin: dict = Depends(require_admin_permission("customers:read"))):
    """Get a specific customer by ID. Rate limited to 100 requests per minute."""
    customer = fetch_customer_by_id(customer_id)
    if not customer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Customer with ID '{customer_id}' not found."
        )
    
    # Return without password hash
    customer.pop("password_hash", None)
    return customer


@router.put("/{customer_id}", response_model=CustomerResponse)
@limiter.limit(get_rate_limit("general"))
def update_customer(request: Request, customer_id: str, payload: CustomerUpdate, current_customer: dict = Depends(get_current_customer)):
    """Update an existing customer's profile. Rate limited to 100 requests per minute."""
    if current_customer["customer_id"] != customer_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only update your own profile.")
    customer = fetch_customer_by_id(customer_id)
    if not customer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Customer with ID '{customer_id}' not found."
        )
    
    # Prepare update data
    update_data = customer.copy()
    
    if payload.name is not None:
        update_data["name"] = payload.name
    if payload.email is not None:
        update_data["email"] = payload.email
    if payload.address is not None:
        update_data["address"] = payload.address
    
    update_data["updated_at"] = datetime.now().isoformat()
    
    try:
        updated_customer = save_customer(update_data)
        # Return without password hash
        updated_customer.pop("password_hash", None)
        return updated_customer
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to update customer: {str(e)}"
        )
