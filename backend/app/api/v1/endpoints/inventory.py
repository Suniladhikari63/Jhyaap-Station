import uuid
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from app.db.database import get_connection, is_postgres
from app.middleware.auth import require_admin_permission

router = APIRouter(prefix="/inventory", tags=["inventory"])


class InventoryMovementCreate(BaseModel):
    product_id: str = Field(..., min_length=1, max_length=120)
    movement_type: Literal["add", "subtract"]
    quantity: int = Field(..., gt=0, le=1000000)
    reason: Optional[str] = Field(default=None, max_length=240)


class InventoryStockSet(BaseModel):
    stock_quantity: int = Field(..., ge=0, le=1000000)
    reason: str = Field(..., min_length=3, max_length=240)


@router.get("/movements", dependencies=[Depends(require_admin_permission("inventory:write"))])
def get_inventory_movements(limit: int = Query(default=200, ge=1, le=1000)):
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            """
            SELECT movements.id, movements.product_id, COALESCE(products.name, movements.product_name) AS product_name,
                   movements.movement_type, movements.quantity, movements.previous_quantity,
                   movements.new_quantity, movements.reason, movements.reference_id,
                   movements.created_by, movements.created_at
            FROM inventory_movements AS movements
            LEFT JOIN products ON products.id = movements.product_id
            ORDER BY movements.created_at DESC
            LIMIT %s
            """ if is_postgres(conn) else """
            SELECT movements.id, movements.product_id, COALESCE(products.name, movements.product_name) AS product_name,
                   movements.movement_type, movements.quantity, movements.previous_quantity,
                   movements.new_quantity, movements.reason, movements.reference_id,
                   movements.created_by, movements.created_at
            FROM inventory_movements AS movements
            LEFT JOIN products ON products.id = movements.product_id
            ORDER BY movements.created_at DESC
            LIMIT ?
            """,
            (limit,),
        )
        rows = cursor.fetchall()
        return [dict(row) if isinstance(row, dict) else dict(zip([column[0] for column in cursor.description], row)) for row in rows]
    finally:
        cursor.close()
        conn.close()


@router.put("/products/{product_id}/stock")
def set_inventory_stock(
    product_id: str,
    payload: InventoryStockSet,
    admin: dict = Depends(require_admin_permission("inventory:write")),
):
    reason = payload.reason.strip()
    if not reason:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Provide a reason for the stock adjustment.")

    conn = get_connection()
    cursor = conn.cursor()
    postgres = is_postgres(conn)
    placeholder = "%s" if postgres else "?"
    lock_clause = " FOR UPDATE" if postgres else ""
    try:
        cursor.execute(
            f"SELECT stockquantity, name FROM products WHERE id = {placeholder}{lock_clause}",
            (product_id,),
        )
        row = cursor.fetchone()
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")
        if isinstance(row, dict):
            current_quantity = row["stockquantity"]
            product_name = row["name"]
        else:
            current_quantity, product_name = row[0], row[1]

        previous_quantity = int(current_quantity or 0)
        new_quantity = payload.stock_quantity
        if new_quantity > previous_quantity:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Incoming stock must be received through a supplier purchase order.",
            )
        if new_quantity == previous_quantity and current_quantity is not None:
            conn.commit()
            return {
                "id": None,
                "product_id": product_id,
                "product_name": product_name,
                "movement_type": "adjustment",
                "quantity": 0,
                "previous_quantity": previous_quantity,
                "new_quantity": new_quantity,
                "reason": reason,
                "unchanged": True,
            }

        cursor.execute(
            f"UPDATE products SET stockquantity = {placeholder} WHERE id = {placeholder}",
            (new_quantity, product_id),
        )

        movement = None
        if new_quantity != previous_quantity:
            movement_type = "add" if new_quantity > previous_quantity else "subtract"
            movement_id = str(uuid.uuid4())
            cursor.execute(
                f"""
                INSERT INTO inventory_movements
                    (id, product_id, product_name, movement_type, quantity, previous_quantity, new_quantity, reason, created_by)
                VALUES ({placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder})
                """,
                (
                    movement_id,
                    product_id,
                    product_name,
                    movement_type,
                    abs(new_quantity - previous_quantity),
                    previous_quantity,
                    new_quantity,
                    reason,
                    admin.get("id"),
                ),
            )
            movement = {
                "id": movement_id,
                "product_id": product_id,
                "product_name": product_name,
                "movement_type": movement_type,
                "quantity": abs(new_quantity - previous_quantity),
                "previous_quantity": previous_quantity,
                "new_quantity": new_quantity,
                "reason": reason,
            }

        conn.commit()
        return movement or {
            "id": None,
            "product_id": product_id,
            "product_name": product_name,
            "movement_type": "adjustment",
            "quantity": 0,
            "previous_quantity": previous_quantity,
            "new_quantity": new_quantity,
            "reason": reason,
            "unchanged": False,
            "initialized": True,
        }
    except HTTPException:
        conn.rollback()
        raise
    except Exception as error:
        conn.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not update the inventory stock count.",
        ) from error
    finally:
        cursor.close()
        conn.close()


@router.post("/movements", status_code=status.HTTP_201_CREATED)
def create_inventory_movement(
    payload: InventoryMovementCreate,
    admin: dict = Depends(require_admin_permission("inventory:write")),
):
    if payload.movement_type == "add":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Incoming stock must be received through a supplier purchase order.",
        )
    conn = get_connection()
    cursor = conn.cursor()
    postgres = is_postgres(conn)
    placeholder = "%s" if postgres else "?"
    lock_clause = " FOR UPDATE" if postgres else ""
    try:
        cursor.execute(
            f"SELECT stockquantity, name FROM products WHERE id = {placeholder}{lock_clause}",
            (payload.product_id,),
        )
        row = cursor.fetchone()
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")
        if isinstance(row, dict):
            current_quantity = row["stockquantity"]
            product_name = row["name"]
        else:
            current_quantity = row[0]
            product_name = row[1]
        previous_quantity = int(current_quantity or 0)
        if payload.movement_type == "subtract" and payload.quantity > previous_quantity:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Cannot subtract more than the available stock.")

        new_quantity = (
            previous_quantity + payload.quantity
            if payload.movement_type == "add"
            else previous_quantity - payload.quantity
        )
        cursor.execute(
            f"UPDATE products SET stockquantity = {placeholder} WHERE id = {placeholder}",
            (new_quantity, payload.product_id),
        )
        movement_id = str(uuid.uuid4())
        cursor.execute(
            f"""
            INSERT INTO inventory_movements
                (id, product_id, product_name, movement_type, quantity, previous_quantity, new_quantity, reason, created_by)
            VALUES ({placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder})
            """,
            (
                movement_id,
                payload.product_id,
                product_name,
                payload.movement_type,
                payload.quantity,
                previous_quantity,
                new_quantity,
                payload.reason.strip() if payload.reason else None,
                admin.get("id"),
            ),
        )
        conn.commit()
        return {
            "id": movement_id,
            "product_id": payload.product_id,
            "product_name": product_name,
            "movement_type": payload.movement_type,
            "quantity": payload.quantity,
            "previous_quantity": previous_quantity,
            "new_quantity": new_quantity,
            "reason": payload.reason.strip() if payload.reason else None,
        }
    except HTTPException:
        conn.rollback()
        raise
    except Exception as error:
        conn.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not save the inventory movement.",
        ) from error
    finally:
        cursor.close()
        conn.close()
