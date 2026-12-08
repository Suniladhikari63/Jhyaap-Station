from datetime import datetime, timedelta, timezone
from typing import Optional

from jose import JWTError, jwt

from app.core.config import settings


def create_order_email_access_token(order: dict) -> str:
    expires_at = datetime.now(timezone.utc) + timedelta(days=30)
    return jwt.encode(
        {
            "sub": str(order["id"]),
            "order_number": str(order.get("order_number")),
            "purpose": "order_email_view",
            "exp": expires_at,
        },
        settings.SECRET_KEY,
        algorithm="HS256",
    )


def has_order_email_access(token: Optional[str], order: dict) -> bool:
    if not token:
        return False
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=["HS256"])
    except JWTError:
        return False
    return (
        payload.get("purpose") == "order_email_view"
        and payload.get("sub") == str(order.get("id"))
        and payload.get("order_number") == str(order.get("order_number"))
    )
