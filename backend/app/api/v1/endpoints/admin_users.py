import re
import sqlite3
import uuid
from typing import Literal, Optional

import psycopg2
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field, field_validator

from app.core.security import get_password_hash
from app.db.database import get_connection, is_postgres
from app.middleware.auth import get_current_admin
from app.middleware.rate_limiter import get_rate_limit, limiter

router = APIRouter(prefix="/admin-users", tags=["admin-users"])

GRANTABLE_ROLES = {
    "order_manager",
    "inventory_manager",
    "marketing_manager",
    "delivery_coordinator",
    "finance_manager",
    "customer_support",
}


def require_owner(admin: dict = Depends(get_current_admin)) -> dict:
    # Legacy admin accounts already have wildcard access and remain the bootstrap owner role.
    if admin.get("role") not in {"owner", "super_admin", "admin"}:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only an owner can manage admin users.")
    return admin


class AdminUserCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=12, max_length=72)
    role: Literal[
        "order_manager",
        "inventory_manager",
        "marketing_manager",
        "delivery_coordinator",
        "finance_manager",
        "customer_support",
    ]

    @field_validator("password")
    @classmethod
    def validate_bcrypt_password_size(cls, password: str) -> str:
        if len(password.encode("utf-8")) > 72:
            raise ValueError("Password must be at most 72 UTF-8 bytes.")
        return password


class AdminUserUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    role: Optional[Literal[
        "order_manager",
        "inventory_manager",
        "marketing_manager",
        "delivery_coordinator",
        "finance_manager",
        "customer_support",
    ]] = None
    is_active: Optional[bool] = None


@router.get("")
@limiter.limit(get_rate_limit("admin"))
def list_admin_users(request: Request, owner: dict = Depends(require_owner)):
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            "SELECT id, name, email, role, is_active, created_at, updated_at FROM admin_users ORDER BY created_at DESC"
        )
        rows = cursor.fetchall()
        if rows and isinstance(rows[0], dict):
            return [dict(row) for row in rows]
        columns = [column[0] for column in cursor.description]
        return [dict(zip(columns, row)) for row in rows]
    finally:
        cursor.close()
        conn.close()


@router.post("", status_code=status.HTTP_201_CREATED)
@limiter.limit(get_rate_limit("admin"))
def create_admin_user(request: Request, payload: AdminUserCreate, owner: dict = Depends(require_owner)):
    email = payload.email.strip().lower()
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Name cannot be empty.")
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Enter a valid email address.")
    conn = get_connection()
    cursor = conn.cursor()
    try:
        values = (str(uuid.uuid4()), email, get_password_hash(payload.password), name, payload.role)
        if is_postgres(conn):
            cursor.execute(
                """INSERT INTO admin_users (id, email, password_hash, name, role, is_active)
                   VALUES (%s, %s, %s, %s, %s, TRUE)
                   RETURNING id, name, email, role, is_active, created_at, updated_at""",
                values,
            )
            saved = cursor.fetchone()
        else:
            cursor.execute(
                """INSERT INTO admin_users (id, email, password_hash, name, role, is_active)
                   VALUES (?, ?, ?, ?, ?, 1)""",
                values,
            )
            cursor.execute(
                "SELECT id, name, email, role, is_active, created_at, updated_at FROM admin_users WHERE id = ?",
                (values[0],),
            )
            saved = cursor.fetchone()
        conn.commit()
        return dict(saved) if isinstance(saved, dict) else dict(zip([column[0] for column in cursor.description], saved))
    except (psycopg2.IntegrityError, sqlite3.IntegrityError) as error:
        conn.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An admin account already uses that email.") from error
    finally:
        cursor.close()
        conn.close()


@router.patch("/{admin_id}")
@limiter.limit(get_rate_limit("admin"))
def update_admin_user(
    request: Request,
    admin_id: str,
    payload: AdminUserUpdate,
    owner: dict = Depends(require_owner),
):
    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No changes were provided.")
    if "name" in changes:
        changes["name"] = changes["name"].strip()
        if not changes["name"]:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Name cannot be empty.")
    conn = get_connection()
    cursor = conn.cursor()
    try:
        placeholder = "%s" if is_postgres(conn) else "?"
        cursor.execute(f"SELECT id, role, is_active FROM admin_users WHERE id = {placeholder}", (admin_id,))
        existing = cursor.fetchone()
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Admin account not found.")
        existing = dict(existing) if isinstance(existing, dict) else dict(zip([column[0] for column in cursor.description], existing))
        if existing["role"] in {"owner", "super_admin", "admin"}:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Owner accounts cannot be changed through this endpoint.")
        if "role" in changes and changes["role"] not in GRANTABLE_ROLES:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Role is not grantable.")
        assignments = ", ".join(f"{column} = {placeholder}" for column in changes)
        values = [value for value in changes.values()]
        assignments += f", updated_at = CURRENT_TIMESTAMP"
        values.append(admin_id)
        cursor.execute(
            f"UPDATE admin_users SET {assignments} WHERE id = {placeholder}",
            tuple(values),
        )
        cursor.execute(
            f"SELECT id, name, email, role, is_active, created_at, updated_at FROM admin_users WHERE id = {placeholder}",
            (admin_id,),
        )
        updated = cursor.fetchone()
        conn.commit()
        return dict(updated) if isinstance(updated, dict) else dict(zip([column[0] for column in cursor.description], updated))
    finally:
        cursor.close()
        conn.close()
