import json

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel

from app.db.database import get_connection, is_postgres
from app.middleware.auth import ROLE_PERMISSIONS, get_current_admin
from app.middleware.rate_limiter import get_rate_limit, limiter

router = APIRouter(prefix="/app-config", tags=["app-config"])
PUBLIC_CONFIG_KEYS = {"trending_products", "flash_sale_products", "payment_qr_codes"}


class AppConfigPayload(BaseModel):
    data: object


@router.get("/{config_key}")
@limiter.limit(get_rate_limit("general"))
def get_app_config(request: Request, config_key: str):
    if config_key not in PUBLIC_CONFIG_KEYS:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Configuration not found.")
    conn = get_connection()
    cursor = conn.cursor()
    try:
        placeholder = "%s" if is_postgres(conn) else "?"
        cursor.execute(f"SELECT payload FROM app_configs WHERE config_key = {placeholder}", (config_key,))
        row = cursor.fetchone()
        if not row:
            return {"data": {} if config_key == "payment_qr_codes" else {"ids": [], "products": []}}
        payload = row[0] if not isinstance(row, dict) else row["payload"]
        return {"data": json.loads(payload)}
    finally:
        cursor.close()
        conn.close()


@router.put("/{config_key}")
@limiter.limit(get_rate_limit("admin"))
def put_app_config(
    request: Request,
    config_key: str,
    payload: AppConfigPayload,
    admin: dict = Depends(get_current_admin),
):
    if config_key not in PUBLIC_CONFIG_KEYS:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Configuration not found.")
    permission = "payments:write" if config_key == "payment_qr_codes" else "marketing:write"
    permissions = ROLE_PERMISSIONS.get(admin.get("role"), set())
    if "*" not in permissions and permission not in permissions:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient role permissions.")
    serialized = json.dumps(payload.data, separators=(",", ":"))
    if len(serialized) > 1_000_000:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="Configuration payload is too large.")
    conn = get_connection()
    cursor = conn.cursor()
    try:
        if is_postgres(conn):
            cursor.execute(
                """INSERT INTO app_configs (config_key, payload, updated_at)
                   VALUES (%s, %s, CURRENT_TIMESTAMP)
                   ON CONFLICT (config_key) DO UPDATE
                   SET payload = EXCLUDED.payload, updated_at = CURRENT_TIMESTAMP""",
                (config_key, serialized),
            )
        else:
            cursor.execute(
                "INSERT OR REPLACE INTO app_configs (config_key, payload, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)",
                (config_key, serialized),
            )
        conn.commit()
        return {"data": payload.data}
    finally:
        cursor.close()
        conn.close()
