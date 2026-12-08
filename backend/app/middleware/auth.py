from fastapi import HTTPException, status, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import JWTError, jwt
from typing import Optional

from app.core.config import settings

security = HTTPBearer()


def verify_token(token: str) -> dict:
    """Verify JWT token and return payload"""
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=["HS256"])
        return payload
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )


def get_current_customer(credentials: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    payload = verify_token(credentials.credentials)
    customer_id = payload.get("sub")
    if not customer_id or payload.get("type", "customer") != "customer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    from app.db.database import get_connection, is_postgres
    conn = get_connection()
    cursor = conn.cursor()
    try:
        placeholder = "%s" if is_postgres(conn) else "?"
        cursor.execute(
            f"SELECT id, phone_number, name, is_active FROM customers WHERE id = {placeholder}",
            (customer_id,),
        )
        row = cursor.fetchone()
        if not row:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Customer account not found.")
        customer = dict(row) if isinstance(row, dict) else dict(zip([col[0] for col in cursor.description], row))
        if not customer.get("is_active", False):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Customer account is inactive.")
        return {"customer_id": customer["id"], "phone_number": customer.get("phone_number"), "name": customer.get("name")}
    finally:
        cursor.close()
        conn.close()


def get_optional_customer(credentials: Optional[HTTPAuthorizationCredentials] = Depends(HTTPBearer(auto_error=False))) -> Optional[dict]:
    """
    Get current authenticated customer if token is provided, otherwise return None.
    This allows optional authentication for endpoints.
    """
    if credentials is None:
        return None
    
    token = credentials.credentials
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=["HS256"])
        customer_id = payload.get("sub")
        if customer_id is None or payload.get("type", "customer") != "customer":
            return None
        from app.db.database import fetch_customer_by_id
        customer = fetch_customer_by_id(customer_id)
        if not customer or not customer.get("is_active", False):
            return None
        return {"customer_id": customer_id, "phone_number": customer.get("phone_number"), "name": customer.get("name")}
    except JWTError:
        return None


def require_customer(customer: dict = Depends(get_current_customer)) -> str:
    """
    Require customer authentication and return customer_id.
    Use this when you need just the customer_id string.
    """
    return customer["customer_id"]


def get_current_admin(credentials: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    """Require a valid JWT belonging to an active admin_users record."""
    payload = verify_token(credentials.credentials)
    admin_id = payload.get("sub")
    if not admin_id or payload.get("type", "admin") != "admin":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid admin authentication credentials.")

    from app.db.database import get_connection, is_postgres
    conn = get_connection()
    cursor = conn.cursor()
    try:
        placeholder = "%s" if is_postgres(conn) else "?"
        cursor.execute(f"SELECT id, email, name, role, is_active FROM admin_users WHERE id = {placeholder}", (admin_id,))
        row = cursor.fetchone()
        if not row:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin account not found.")
        admin = dict(row) if isinstance(row, dict) else dict(zip([column[0] for column in cursor.description], row))
        allowed_roles = {
            "super_admin", "admin", "owner", "order_manager", "inventory_manager",
            "marketing_manager", "delivery_coordinator", "finance_manager", "customer_support",
        }
        if not admin.get("is_active", False) or admin.get("role") not in allowed_roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access is not allowed.")
        return admin
    finally:
        cursor.close()
        conn.close()


def get_current_rider(credentials: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    """Require a valid JWT belonging to an active rider_credentials record."""
    payload = verify_token(credentials.credentials)
    rider_id = payload.get("sub")
    if not rider_id or payload.get("type", "rider") != "rider":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid rider authentication credentials.")

    from app.db.database import get_connection, is_postgres
    conn = get_connection()
    cursor = conn.cursor()
    try:
        placeholder = "%s" if is_postgres(conn) else "?"
        cursor.execute(f"SELECT id, name, phone_number, status FROM rider_credentials WHERE id = {placeholder}", (rider_id,))
        row = cursor.fetchone()
        if not row:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Rider account not found.")
        rider = dict(row) if isinstance(row, dict) else dict(zip([column[0] for column in cursor.description], row))
        if rider.get("status") != "active":
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Rider account is not active.")
        return rider
    finally:
        cursor.close()
        conn.close()


ROLE_PERMISSIONS = {
    "super_admin": {"*"},
    "owner": {"*"},
    "admin": {"*"},
    "order_manager": {"orders:read", "orders:write", "customers:read", "riders:read"},
    "inventory_manager": {"products:read", "products:write", "inventory:write", "categories:write"},
    "marketing_manager": {"marketing:write", "products:read", "categories:read"},
    "delivery_coordinator": {"orders:read", "orders:write", "riders:read", "riders:write", "delivery_fees:write"},
    "finance_manager": {"reports:read", "payments:write", "earnings:read", "finance:write"},
    "customer_support": {"orders:read", "customers:read", "notifications:write"},
}


def require_admin_permission(permission: str):
    def dependency(admin: dict = Depends(get_current_admin)) -> dict:
        permissions = ROLE_PERMISSIONS.get(admin.get("role"), set())
        if "*" not in permissions and permission not in permissions:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient role permissions.")
        return admin
    return dependency


def require_any_admin_permission(*permissions: str):
    def dependency(admin: dict = Depends(get_current_admin)) -> dict:
        granted_permissions = ROLE_PERMISSIONS.get(admin.get("role"), set())
        if "*" not in granted_permissions and not granted_permissions.intersection(permissions):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient role permissions.")
        return admin
    return dependency
