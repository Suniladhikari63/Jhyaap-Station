import json
import uuid
from datetime import date, datetime
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.db.database import fetch_all_orders, fetch_order_by_id, get_connection, is_postgres, save_order
from app.middleware.auth import require_admin_permission, require_any_admin_permission

router = APIRouter(prefix="/admin-operations", tags=["admin-operations"])


class SupplierPayload(BaseModel):
    name: str = Field(..., min_length=2, max_length=160)
    contact_name: Optional[str] = Field(default=None, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=30)
    email: Optional[str] = Field(default=None, max_length=255)
    address: Optional[str] = Field(default=None, max_length=500)
    notes: Optional[str] = Field(default=None, max_length=1000)


class PurchaseOrderItem(BaseModel):
    product_id: str = Field(..., min_length=1, max_length=120)
    quantity: int = Field(..., gt=0, le=100000)
    unit_cost: float = Field(..., ge=0, le=100000000)


class PurchaseOrderCreate(BaseModel):
    supplier_id: str = Field(..., min_length=1, max_length=120)
    items: list[PurchaseOrderItem] = Field(..., min_length=1, max_length=200)
    notes: Optional[str] = Field(default=None, max_length=1000)


class PurchaseOrderStatusUpdate(BaseModel):
    status: Literal["ordered", "received", "cancelled"]


class PosItem(BaseModel):
    product_id: str = Field(..., min_length=1, max_length=120)
    quantity: int = Field(..., gt=0, le=100000)


class PosSaleCreate(BaseModel):
    customer_id: Optional[str] = Field(default=None, max_length=120)
    walk_in_name: Optional[str] = Field(default=None, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=30)
    payment_method: Literal["cash", "online", "card", "other"] = "cash"
    items: list[PosItem] = Field(..., min_length=1, max_length=200)
    notes: Optional[str] = Field(default=None, max_length=500)


class SettlementCreate(BaseModel):
    period_start: date
    period_end: date
    payment_method: Literal["cash", "online", "card", "other"]
    amount: float = Field(..., gt=0, le=1000000000)
    reference: Optional[str] = Field(default=None, max_length=120)
    notes: Optional[str] = Field(default=None, max_length=1000)


class SettlementStatusUpdate(BaseModel):
    status: Literal["reconciled", "void"]


class RiderCodSettlementItem(BaseModel):
    order_id: str = Field(..., min_length=1, max_length=120)
    cash_amount: float = Field(default=0, ge=0, le=1000000000)
    online_amount: float = Field(default=0, ge=0, le=1000000000)


class RiderCodSettlementCreate(BaseModel):
    rider_id: str = Field(..., min_length=1, max_length=120)
    settlement_date: date
    reference: Optional[str] = Field(default=None, max_length=120)
    notes: Optional[str] = Field(default=None, max_length=1000)
    items: list[RiderCodSettlementItem] = Field(..., min_length=1, max_length=500)


class RiderCodSettlementStatusUpdate(BaseModel):
    status: Literal["paid", "void"]


class FinanceEntryCreate(BaseModel):
    entry_type: Literal["expense", "payable", "receivable"]
    category: str = Field(..., min_length=2, max_length=100)
    description: str = Field(..., min_length=2, max_length=500)
    amount: float = Field(..., gt=0, le=1000000000)
    due_date: Optional[date] = None
    reference: Optional[str] = Field(default=None, max_length=120)
    notes: Optional[str] = Field(default=None, max_length=1000)


class FinanceEntryStatusUpdate(BaseModel):
    status: Literal["paid", "cancelled"]


def _row_dict(cursor, row):
    if isinstance(row, dict):
        return dict(row)
    return dict(zip([column[0] for column in cursor.description], row))


def _audit(cursor, postgres, admin, action, entity_type, entity_id, details=None):
    placeholder = "%s" if postgres else "?"
    details_json = json.dumps(details or {})
    details_value = f"{placeholder}::jsonb" if postgres else placeholder
    cursor.execute(
        f"""
        INSERT INTO admin_audit_log
            (id, actor_id, actor_name, action, entity_type, entity_id, details)
        VALUES ({placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder}, {details_value})
        """,
        (
            str(uuid.uuid4()),
            admin.get("id"),
            admin.get("name") or admin.get("email") or "Admin",
            action,
            entity_type,
            entity_id,
            details_json,
        ),
    )


@router.get("/suppliers", dependencies=[Depends(require_admin_permission("inventory:write"))])
def list_suppliers():
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT * FROM suppliers WHERE is_active = TRUE ORDER BY name")
        return [_row_dict(cursor, row) for row in cursor.fetchall()]
    finally:
        cursor.close()
        conn.close()


@router.post("/suppliers", status_code=status.HTTP_201_CREATED)
def create_supplier(payload: SupplierPayload, admin: dict = Depends(require_admin_permission("inventory:write"))):
    values = payload.model_dump()
    values["name"] = values["name"].strip()
    if not values["name"]:
        raise HTTPException(status_code=422, detail="Supplier name is required.")
    conn = get_connection()
    cursor = conn.cursor()
    supplier_id = str(uuid.uuid4())
    try:
        cursor.execute(
            """
            INSERT INTO suppliers (id, name, contact_name, phone, email, address, notes, created_by)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING *
            """,
            (supplier_id, values["name"], values["contact_name"], values["phone"], values["email"],
             values["address"], values["notes"], admin.get("id")),
        )
        supplier = _row_dict(cursor, cursor.fetchone())
        _audit(cursor, is_postgres(conn), admin, "created", "supplier", supplier_id, {"name": supplier["name"]})
        conn.commit()
        return supplier
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


@router.put("/suppliers/{supplier_id}")
def update_supplier(supplier_id: str, payload: SupplierPayload, admin: dict = Depends(require_admin_permission("inventory:write"))):
    values = payload.model_dump()
    values["name"] = values["name"].strip()
    if not values["name"]:
        raise HTTPException(status_code=422, detail="Supplier name is required.")
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            """
            UPDATE suppliers
            SET name = %s, contact_name = %s, phone = %s, email = %s, address = %s,
                notes = %s, updated_at = CURRENT_TIMESTAMP
            WHERE id = %s AND is_active = TRUE
            RETURNING *
            """,
            (values["name"], values["contact_name"], values["phone"], values["email"],
             values["address"], values["notes"], supplier_id),
        )
        row = cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Supplier not found.")
        supplier = _row_dict(cursor, row)
        _audit(cursor, is_postgres(conn), admin, "updated", "supplier", supplier_id, {"name": supplier["name"]})
        conn.commit()
        return supplier
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


@router.delete("/suppliers/{supplier_id}")
def archive_supplier(supplier_id: str, admin: dict = Depends(require_admin_permission("inventory:write"))):
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            "UPDATE suppliers SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP WHERE id = %s AND is_active = TRUE RETURNING id",
            (supplier_id,),
        )
        if not cursor.fetchone():
            raise HTTPException(status_code=404, detail="Supplier not found.")
        _audit(cursor, is_postgres(conn), admin, "archived", "supplier", supplier_id)
        conn.commit()
        return {"success": True}
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


@router.get("/purchase-orders", dependencies=[Depends(require_admin_permission("inventory:write"))])
def list_purchase_orders():
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            """
            SELECT purchase_orders.*, suppliers.name AS supplier_name
            FROM purchase_orders
            JOIN suppliers ON suppliers.id = purchase_orders.supplier_id
            ORDER BY purchase_orders.created_at DESC
            """
        )
        rows = [_row_dict(cursor, row) for row in cursor.fetchall()]
        for row in rows:
            if isinstance(row.get("items"), str):
                row["items"] = json.loads(row["items"])
        return rows
    finally:
        cursor.close()
        conn.close()


@router.post("/purchase-orders", status_code=status.HTTP_201_CREATED)
def create_purchase_order(payload: PurchaseOrderCreate, admin: dict = Depends(require_admin_permission("inventory:write"))):
    conn = get_connection()
    cursor = conn.cursor()
    po_id = str(uuid.uuid4())
    po_number = f"PO-{datetime.now().strftime('%y%m%d')}-{po_id[:6].upper()}"
    items = [item.model_dump() for item in payload.items]
    subtotal = round(sum(item["quantity"] * item["unit_cost"] for item in items), 2)
    try:
        cursor.execute("SELECT id FROM suppliers WHERE id = %s AND is_active = TRUE", (payload.supplier_id,))
        if not cursor.fetchone():
            raise HTTPException(status_code=404, detail="Active supplier not found.")
        for item in items:
            cursor.execute("SELECT name FROM products WHERE id = %s", (item["product_id"],))
            product = cursor.fetchone()
            if not product:
                raise HTTPException(status_code=404, detail=f"Product {item['product_id']} was not found.")
            item["product_name"] = product["name"] if isinstance(product, dict) else product[0]
            item["line_total"] = round(item["quantity"] * item["unit_cost"], 2)
        cursor.execute(
            """
            INSERT INTO purchase_orders (id, po_number, supplier_id, status, items, subtotal, notes, created_by)
            VALUES (%s, %s, %s, 'draft', %s::jsonb, %s, %s, %s)
            RETURNING *
            """,
            (po_id, po_number, payload.supplier_id, json.dumps(items), subtotal, payload.notes, admin.get("id")),
        )
        po = _row_dict(cursor, cursor.fetchone())
        _audit(cursor, is_postgres(conn), admin, "created", "purchase_order", po_id, {"po_number": po_number})
        conn.commit()
        return po
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


@router.patch("/purchase-orders/{po_id}/status")
def update_purchase_order_status(po_id: str, payload: PurchaseOrderStatusUpdate, admin: dict = Depends(require_admin_permission("inventory:write"))):
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT * FROM purchase_orders WHERE id = %s FOR UPDATE", (po_id,))
        row = cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Purchase order not found.")
        po = _row_dict(cursor, row)
        current_status = po["status"]
        allowed = {"draft": {"ordered", "cancelled"}, "ordered": {"received", "cancelled"}}
        if payload.status not in allowed.get(current_status, set()):
            raise HTTPException(status_code=409, detail=f"Cannot move a {current_status} purchase order to {payload.status}.")
        if payload.status == "received":
            items = po["items"] if isinstance(po["items"], list) else json.loads(po["items"])
            for item in items:
                cursor.execute(
                    "SELECT name, COALESCE(stockquantity, 0) AS stockquantity FROM products WHERE id = %s FOR UPDATE",
                    (item["product_id"],),
                )
                product_row = cursor.fetchone()
                if not product_row:
                    raise HTTPException(status_code=404, detail=f"Product {item['product_id']} was not found.")
                product = _row_dict(cursor, product_row)
                previous = int(product["stockquantity"] or 0)
                quantity = int(item["quantity"])
                updated = previous + quantity
                cursor.execute("UPDATE products SET stockquantity = %s, instock = 1 WHERE id = %s", (updated, item["product_id"]))
                cursor.execute(
                    """
                    INSERT INTO inventory_movements
                        (id, product_id, product_name, movement_type, quantity, previous_quantity, new_quantity, reason, reference_id, created_by)
                    VALUES (%s, %s, %s, 'add', %s, %s, %s, %s, %s, %s)
                    """,
                    (str(uuid.uuid4()), item["product_id"], product["name"], quantity, previous, updated,
                     f"Purchase order {po['po_number']} received", po_id, admin.get("id")),
                )
        cursor.execute(
            "UPDATE purchase_orders SET status = %s, received_at = CASE WHEN %s = 'received' THEN CURRENT_TIMESTAMP ELSE received_at END, updated_at = CURRENT_TIMESTAMP WHERE id = %s RETURNING *",
            (payload.status, payload.status, po_id),
        )
        updated_po = _row_dict(cursor, cursor.fetchone())
        _audit(cursor, is_postgres(conn), admin, "status_changed", "purchase_order", po_id, {"from": current_status, "to": payload.status})
        conn.commit()
        return updated_po
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


@router.get("/pos-sales", dependencies=[Depends(require_admin_permission("orders:read"))])
def list_pos_sales():
    orders = fetch_all_orders()
    return [order for order in orders if order.get("source") == "pos"]


@router.post("/pos-sales", status_code=status.HTTP_201_CREATED)
def create_pos_sale(payload: PosSaleCreate, admin: dict = Depends(require_admin_permission("orders:write"))):
    if not payload.customer_id and not (payload.walk_in_name or "").strip():
        raise HTTPException(status_code=422, detail="Choose a customer or enter a walk-in customer name.")
    conn = get_connection()
    cursor = conn.cursor()
    items = []
    try:
        customer_name = (payload.walk_in_name or "").strip() or None
        customer_phone = payload.phone
        if payload.customer_id:
            cursor.execute("SELECT id, name, phone_number FROM customers WHERE id = %s AND is_active = TRUE", (payload.customer_id,))
            customer_row = cursor.fetchone()
            if not customer_row:
                raise HTTPException(status_code=404, detail="Customer not found.")
            customer = _row_dict(cursor, customer_row)
            customer_name = customer.get("name")
            customer_phone = customer_phone or customer.get("phone_number")
        subtotal = 0.0
        for item in payload.items:
            cursor.execute("SELECT id, name, price FROM products WHERE id = %s AND instock = 1", (item.product_id,))
            row = cursor.fetchone()
            if not row:
                raise HTTPException(status_code=404, detail=f"Product {item.product_id} is unavailable.")
            product = _row_dict(cursor, row)
            unit_price = float(product["price"])
            items.append({
                "product_id": product["id"],
                "name": product["name"],
                "quantity": item.quantity,
                "price": unit_price,
            })
            subtotal += unit_price * item.quantity
        order_id = str(uuid.uuid4())
        order = {
            "id": order_id,
            "customer_id": payload.customer_id,
            "customer_name": customer_name,
            "customer_phone": customer_phone,
            "created_by": admin.get("id"),
            "source": "pos",
            "status": "delivered",
            "items": items,
            "subtotal": round(subtotal, 2),
            "delivery_fee": 0,
            "tax": 0,
            "total": round(subtotal, 2),
            "delivery_address": "In-store sale",
            "delivery_notes": payload.notes,
            "payment_method": payload.payment_method,
            "payment_status": "paid",
            "remaining_due": 0,
        }
        save_order(order)
        saved = fetch_order_by_id(order_id)
        _audit(cursor, is_postgres(conn), admin, "created", "pos_sale", order_id, {
            "total": order["total"],
            "payment_method": order["payment_method"],
            "items": len(items),
        })
        conn.commit()
        return saved
    except HTTPException:
        conn.rollback()
        raise
    except ValueError as exc:
        conn.rollback()
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except Exception as exc:
        conn.rollback()
        raise HTTPException(status_code=500, detail="Unable to create the POS sale.") from exc
    finally:
        cursor.close()
        conn.close()


@router.get("/settlements", dependencies=[Depends(require_admin_permission("reports:read"))])
def list_settlements():
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT * FROM payment_settlements ORDER BY period_end DESC, created_at DESC")
        return [_row_dict(cursor, row) for row in cursor.fetchall()]
    finally:
        cursor.close()
        conn.close()


@router.post("/settlements", status_code=status.HTTP_201_CREATED)
def create_settlement(payload: SettlementCreate, admin: dict = Depends(require_admin_permission("finance:write"))):
    if payload.period_start > payload.period_end:
        raise HTTPException(status_code=422, detail="The settlement start date must be before its end date.")
    settlement_id = str(uuid.uuid4())
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            """
            INSERT INTO payment_settlements
                (id, period_start, period_end, payment_method, amount, reference, notes, created_by)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING *
            """,
            (settlement_id, payload.period_start, payload.period_end, payload.payment_method, payload.amount,
             payload.reference, payload.notes, admin.get("id")),
        )
        settlement = _row_dict(cursor, cursor.fetchone())
        _audit(cursor, is_postgres(conn), admin, "created", "settlement", settlement_id, {"amount": payload.amount})
        conn.commit()
        return settlement
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


@router.patch("/settlements/{settlement_id}/status")
def update_settlement_status(settlement_id: str, payload: SettlementStatusUpdate, admin: dict = Depends(require_admin_permission("finance:write"))):
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            "UPDATE payment_settlements SET status = %s, updated_at = CURRENT_TIMESTAMP WHERE id = %s AND status = 'pending' RETURNING *",
            (payload.status, settlement_id),
        )
        row = cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Pending settlement not found.")
        settlement = _row_dict(cursor, row)
        _audit(cursor, is_postgres(conn), admin, "status_changed", "settlement", settlement_id, {"to": payload.status})
        conn.commit()
        return settlement
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


@router.get("/rider-cod/orders", dependencies=[Depends(require_any_admin_permission("reports:read", "finance:write"))])
def list_rider_cod_orders():
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("""
            WITH collections AS (
                SELECT
                    p.order_id,
                    MAX(p.rider_id) AS rider_id,
                    SUM(CASE
                        WHEN p.amount > 0 THEN
                            (CASE
                                WHEN COALESCE(p.cash_amount, 0) = 0 AND COALESCE(p.online_amount, 0) = 0
                                     AND p.method IN ('cod', 'cash') THEN p.amount
                                ELSE COALESCE(p.cash_amount, 0)
                            END) * p.verified_amount / p.amount
                        WHEN COALESCE(p.cash_amount, 0) = 0 AND COALESCE(p.online_amount, 0) = 0
                             AND p.method IN ('cod', 'cash') THEN p.verified_amount
                        ELSE 0
                    END) AS cash_collected,
                    SUM(CASE
                        WHEN p.amount > 0 THEN
                            (CASE
                                WHEN COALESCE(p.cash_amount, 0) = 0 AND COALESCE(p.online_amount, 0) = 0
                                     AND p.method IN ('online', 'qr', 'esewa', 'khalti', 'fonepay') THEN p.amount
                                ELSE COALESCE(p.online_amount, 0)
                            END) * p.verified_amount / p.amount
                        WHEN COALESCE(p.cash_amount, 0) = 0 AND COALESCE(p.online_amount, 0) = 0
                             AND p.method IN ('online', 'qr', 'esewa', 'khalti', 'fonepay') THEN p.verified_amount
                        ELSE 0
                    END) AS online_collected
                FROM payments p
                WHERE p.rider_id IS NOT NULL
                  AND p.status IN ('verified', 'paid', 'completed', 'succeeded')
                  AND p.verified_amount > 0
                GROUP BY p.order_id
            ),
            allocations AS (
                SELECT
                    i.order_id,
                    SUM(CASE WHEN s.status = 'paid' THEN i.cash_amount ELSE 0 END) AS cash_paid,
                    SUM(CASE WHEN s.status IN ('pending', 'paid') THEN i.cash_amount ELSE 0 END) AS cash_reserved,
                    SUM(CASE WHEN s.status = 'paid' THEN i.online_amount ELSE 0 END) AS online_paid,
                    SUM(CASE WHEN s.status IN ('pending', 'paid') THEN i.online_amount ELSE 0 END) AS online_reserved
                FROM rider_cod_settlement_items i
                JOIN rider_cod_settlements s ON s.id = i.settlement_id
                GROUP BY i.order_id
            )
            SELECT
                o.id, o.order_number, o.customer_name, o.customer_phone, o.created_at, o.total,
                COALESCE(o.remaining_due, o.total) AS customer_remaining_due,
                COALESCE(c.rider_id, o.rider_id) AS rider_id,
                COALESCE(r.name, 'Unknown rider') AS rider_name,
                COALESCE(c.cash_collected, 0) AS cash_collected,
                COALESCE(c.online_collected, 0) AS online_collected,
                COALESCE(a.cash_paid, 0) AS cash_remitted,
                COALESCE(a.online_paid, 0) AS online_remitted,
                GREATEST(COALESCE(c.cash_collected, 0) - COALESCE(a.cash_reserved, 0), 0) AS cash_available,
                GREATEST(COALESCE(c.online_collected, 0) - COALESCE(a.online_reserved, 0), 0) AS online_available
            FROM orders o
            JOIN collections c ON c.order_id = o.id
            LEFT JOIN rider_credentials r ON r.id = COALESCE(c.rider_id, o.rider_id)
            LEFT JOIN allocations a ON a.order_id = o.id
            WHERE o.status = 'delivered'
              AND o.payment_method = 'cod'
              AND COALESCE(o.source, 'website') = 'website'
              AND (COALESCE(c.cash_collected, 0) + COALESCE(c.online_collected, 0)) > 0
            ORDER BY o.created_at DESC
        """)
        return [_row_dict(cursor, row) for row in cursor.fetchall()]
    finally:
        cursor.close()
        conn.close()


@router.get("/rider-cod/settlements", dependencies=[Depends(require_any_admin_permission("reports:read", "finance:write"))])
def list_rider_cod_settlements(limit: int = 200):
    if not 1 <= limit <= 1000:
        raise HTTPException(status_code=422, detail="Limit must be between 1 and 1000.")
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            """
            SELECT s.*, r.name AS rider_name,
                COALESCE(SUM(i.cash_amount), 0) AS cash_amount,
                COALESCE(SUM(i.online_amount), 0) AS online_amount,
                COUNT(i.id) AS item_count
            FROM rider_cod_settlements s
            JOIN rider_credentials r ON r.id = s.rider_id
            LEFT JOIN rider_cod_settlement_items i ON i.settlement_id = s.id
            GROUP BY s.id, r.name
            ORDER BY s.settlement_date DESC, s.created_at DESC
            LIMIT %s
            """,
            (limit,),
        )
        settlements = [_row_dict(cursor, row) for row in cursor.fetchall()]
        for settlement in settlements:
            cursor.execute(
                """
                SELECT i.order_id, o.order_number, o.customer_name, i.cash_amount, i.online_amount
                FROM rider_cod_settlement_items i
                JOIN orders o ON o.id = i.order_id
                WHERE i.settlement_id = %s
                ORDER BY o.order_number
                """,
                (settlement["id"],),
            )
            settlement["items"] = [_row_dict(cursor, row) for row in cursor.fetchall()]
        return settlements
    finally:
        cursor.close()
        conn.close()


@router.post("/rider-cod/settlements", status_code=status.HTTP_201_CREATED)
def create_rider_cod_settlement(
    payload: RiderCodSettlementCreate,
    admin: dict = Depends(require_admin_permission("finance:write")),
):
    if len({item.order_id for item in payload.items}) != len(payload.items):
        raise HTTPException(status_code=422, detail="An order may appear only once in a settlement.")
    if any(item.cash_amount + item.online_amount <= 0 for item in payload.items):
        raise HTTPException(status_code=422, detail="Each settlement order must include a positive cash or rider-QR amount.")

    conn = get_connection()
    cursor = conn.cursor()
    settlement_id = str(uuid.uuid4())
    placeholder = "%s" if is_postgres(conn) else "?"
    lock_clause = " FOR UPDATE" if is_postgres(conn) else ""
    try:
        cursor.execute(
            f"SELECT id FROM rider_credentials WHERE id = {placeholder} AND status = 'active'",
            (payload.rider_id,),
        )
        if not cursor.fetchone():
            raise HTTPException(status_code=404, detail="Active rider not found.")
        cursor.execute(
            f"""
            SELECT COALESCE(SUM(p.verified_amount), 0) AS collected
            FROM payments p
            JOIN orders o ON o.id = p.order_id
            WHERE p.rider_id = {placeholder} AND o.rider_id = {placeholder}
              AND o.status = 'delivered' AND o.payment_method = 'cod'
              AND COALESCE(o.source, 'website') = 'website'
              AND p.status IN ('verified', 'paid', 'completed', 'succeeded')
              AND p.verified_amount > 0
            """,
            (payload.rider_id, payload.rider_id),
        )
        collected_total = float(_row_dict(cursor, cursor.fetchone()).get("collected") or 0)
        cursor.execute(
            f"""SELECT COALESCE(SUM(i.cash_amount + i.online_amount), 0) AS reserved
               FROM rider_cod_settlement_items i
               JOIN rider_cod_settlements s ON s.id = i.settlement_id
               WHERE s.rider_id = {placeholder} AND s.status IN ('pending', 'paid')""",
            (payload.rider_id,),
        )
        reserved_total = float(_row_dict(cursor, cursor.fetchone()).get("reserved") or 0)
        cursor.execute(
            f"SELECT COALESCE(SUM(approved_amount), 0) AS approved FROM rider_deduction_requests WHERE rider_id = {placeholder} AND status = 'approved'",
            (payload.rider_id,),
        )
        approved_row = _row_dict(cursor, cursor.fetchone())
        net_available = max(
            0.0,
            collected_total - reserved_total - float(approved_row.get("approved") or 0),
        )
        requested_amount = sum(item.cash_amount + item.online_amount for item in payload.items)
        if requested_amount > net_available + 0.005:
            raise HTTPException(status_code=409, detail="Settlement exceeds the rider's net outstanding COD liability.")

        cursor.execute(
            f"""
            INSERT INTO rider_cod_settlements
                (id, rider_id, settlement_date, reference, notes, status, created_by)
            VALUES ({placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder}, 'pending', {placeholder})
            """,
            (settlement_id, payload.rider_id, payload.settlement_date, payload.reference, payload.notes, admin.get("id")),
        )
        for item in payload.items:
            cursor.execute(
                f"SELECT id FROM orders WHERE id = {placeholder}{lock_clause}",
                (item.order_id,),
            )
            if not cursor.fetchone():
                raise HTTPException(status_code=404, detail=f"Order {item.order_id} was not found.")
            cursor.execute(
                f"""
                SELECT o.id, o.rider_id,
                    COALESCE(SUM(CASE
                        WHEN p.amount > 0 THEN
                            (CASE
                                WHEN COALESCE(p.cash_amount, 0) = 0 AND COALESCE(p.online_amount, 0) = 0
                                     AND p.method IN ('cod', 'cash') THEN p.amount
                                ELSE COALESCE(p.cash_amount, 0)
                            END) * p.verified_amount / p.amount
                        WHEN COALESCE(p.cash_amount, 0) = 0 AND COALESCE(p.online_amount, 0) = 0
                             AND p.method IN ('cod', 'cash') THEN p.verified_amount
                        ELSE 0
                    END), 0) AS cash_collected,
                    COALESCE(SUM(CASE
                        WHEN p.amount > 0 THEN
                            (CASE
                                WHEN COALESCE(p.cash_amount, 0) = 0 AND COALESCE(p.online_amount, 0) = 0
                                     AND p.method IN ('online', 'qr', 'esewa', 'khalti', 'fonepay') THEN p.amount
                                ELSE COALESCE(p.online_amount, 0)
                            END) * p.verified_amount / p.amount
                        WHEN COALESCE(p.cash_amount, 0) = 0 AND COALESCE(p.online_amount, 0) = 0
                             AND p.method IN ('online', 'qr', 'esewa', 'khalti', 'fonepay') THEN p.verified_amount
                        ELSE 0
                    END), 0) AS online_collected
                FROM orders o
                JOIN payments p ON p.order_id = o.id
                WHERE o.id = {placeholder}
                  AND o.status = 'delivered'
                  AND o.payment_method = 'cod'
                  AND COALESCE(o.source, 'website') = 'website'
                  AND p.rider_id = {placeholder}
                  AND p.status IN ('verified', 'paid', 'completed', 'succeeded')
                  AND p.verified_amount > 0
                GROUP BY o.id, o.rider_id
                """,
                (item.order_id, payload.rider_id),
            )
            order_row = cursor.fetchone()
            if not order_row:
                raise HTTPException(status_code=404, detail=f"Delivered COD order {item.order_id} was not found for this rider.")
            order = _row_dict(cursor, order_row)

            cursor.execute(
                f"""
                SELECT
                    COALESCE(SUM(i.cash_amount), 0) AS cash_reserved,
                    COALESCE(SUM(i.online_amount), 0) AS online_reserved
                FROM rider_cod_settlement_items i
                JOIN rider_cod_settlements s ON s.id = i.settlement_id
                WHERE i.order_id = {placeholder} AND s.status IN ('pending', 'paid')
                """,
                (item.order_id,),
            )
            allocated = _row_dict(cursor, cursor.fetchone())
            cash_available = float(order["cash_collected"] or 0) - float(allocated["cash_reserved"] or 0)
            online_available = float(order["online_collected"] or 0) - float(allocated["online_reserved"] or 0)
            if item.cash_amount > cash_available + 0.005 or item.online_amount > online_available + 0.005:
                raise HTTPException(status_code=409, detail=f"Remittance for order {item.order_id} exceeds the unsettled cash or rider-QR collection.")
            cursor.execute(
                f"""
                INSERT INTO rider_cod_settlement_items
                    (id, settlement_id, order_id, cash_amount, online_amount)
                VALUES ({placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder})
                """,
                (str(uuid.uuid4()), settlement_id, item.order_id, item.cash_amount, item.online_amount),
            )
        _audit(cursor, is_postgres(conn), admin, "created", "rider_cod_settlement", settlement_id, {
            "rider_id": payload.rider_id,
            "orders": len(payload.items),
            "cash_amount": round(sum(item.cash_amount for item in payload.items), 2),
            "online_amount": round(sum(item.online_amount for item in payload.items), 2),
        })
        conn.commit()
        return {"id": settlement_id, "status": "pending"}
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


@router.patch("/rider-cod/settlements/{settlement_id}/status")
def update_rider_cod_settlement_status(
    settlement_id: str,
    payload: RiderCodSettlementStatusUpdate,
    admin: dict = Depends(require_admin_permission("finance:write")),
):
    conn = get_connection()
    cursor = conn.cursor()
    placeholder = "%s" if is_postgres(conn) else "?"
    try:
        if payload.status == "paid":
            cursor.execute(
                f"""
                SELECT i.order_id,
                    SUM(i.cash_amount) AS allocated_cash,
                    SUM(i.online_amount) AS allocated_online
                FROM rider_cod_settlement_items i
                WHERE i.settlement_id = {placeholder}
                GROUP BY i.order_id
                """,
                (settlement_id,),
            )
            allocations = [_row_dict(cursor, row) for row in cursor.fetchall()]
            if not allocations:
                raise HTTPException(status_code=409, detail="A remittance without allocations cannot be confirmed.")
            for allocation in allocations:
                cursor.execute(
                    f"""
                    SELECT
                        COALESCE(SUM(CASE
                            WHEN p.amount > 0 THEN
                                (CASE
                                    WHEN COALESCE(p.cash_amount, 0) = 0 AND COALESCE(p.online_amount, 0) = 0
                                         AND p.method IN ('cod', 'cash') THEN p.amount
                                    ELSE COALESCE(p.cash_amount, 0)
                                END) * p.verified_amount / p.amount
                            WHEN COALESCE(p.cash_amount, 0) = 0 AND COALESCE(p.online_amount, 0) = 0
                                 AND p.method IN ('cod', 'cash') THEN p.verified_amount
                            ELSE 0
                        END), 0) AS verified_cash,
                        COALESCE(SUM(CASE
                            WHEN p.amount > 0 THEN
                                (CASE
                                    WHEN COALESCE(p.cash_amount, 0) = 0 AND COALESCE(p.online_amount, 0) = 0
                                         AND p.method IN ('online', 'qr', 'esewa', 'khalti', 'fonepay') THEN p.amount
                                    ELSE COALESCE(p.online_amount, 0)
                                END) * p.verified_amount / p.amount
                            WHEN COALESCE(p.cash_amount, 0) = 0 AND COALESCE(p.online_amount, 0) = 0
                                 AND p.method IN ('online', 'qr', 'esewa', 'khalti', 'fonepay') THEN p.verified_amount
                            ELSE 0
                        END), 0) AS verified_online
                    FROM payments p
                    JOIN orders o ON o.id = p.order_id
                    WHERE p.order_id = {placeholder} AND p.rider_id = (
                        SELECT rider_id FROM rider_cod_settlements WHERE id = {placeholder}
                    )
                      AND p.status IN ('verified', 'paid', 'completed', 'succeeded')
                      AND p.verified_amount > 0
                      AND o.status = 'delivered'
                      AND o.payment_method = 'cod'
                      AND COALESCE(o.source, 'website') = 'website'
                    """,
                    (allocation["order_id"], settlement_id),
                )
                verified = _row_dict(cursor, cursor.fetchone())
                cursor.execute(
                    f"""
                    SELECT COALESCE(SUM(i.cash_amount), 0) AS reserved_cash,
                           COALESCE(SUM(i.online_amount), 0) AS reserved_online
                    FROM rider_cod_settlement_items i
                    JOIN rider_cod_settlements s ON s.id = i.settlement_id
                    WHERE i.order_id = {placeholder} AND s.status IN ('pending', 'paid')
                      AND s.id <> {placeholder}
                    """,
                    (allocation["order_id"], settlement_id),
                )
                other_allocations = _row_dict(cursor, cursor.fetchone())
                if (
                    float(allocation["allocated_cash"] or 0) + float(other_allocations["reserved_cash"] or 0)
                    > float(verified["verified_cash"] or 0) + 0.005
                    or float(allocation["allocated_online"] or 0) + float(other_allocations["reserved_online"] or 0)
                    > float(verified["verified_online"] or 0) + 0.005
                ):
                    raise HTTPException(
                        status_code=409,
                        detail=f"Remittance allocation for order {allocation['order_id']} exceeds verified collections.",
                    )
        cursor.execute(
            f"""
            UPDATE rider_cod_settlements
            SET status = {placeholder}, updated_at = CURRENT_TIMESTAMP
            WHERE id = {placeholder} AND status = 'pending'
            RETURNING id, rider_id, status
            """,
            (payload.status, settlement_id),
        )
        row = cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Pending rider COD remittance not found.")
        settlement = _row_dict(cursor, row)
        _audit(cursor, is_postgres(conn), admin, "status_changed", "rider_cod_settlement", settlement_id, {
            "to": payload.status,
            "rider_id": settlement["rider_id"],
        })
        placeholder = "%s" if is_postgres(conn) else "?"
        details_placeholder = f"{placeholder}::jsonb" if is_postgres(conn) else placeholder
        cursor.execute(
            f"""INSERT INTO financial_audit_events
                (id, actor_type, actor_id, event_type, entity_type, entity_id, details)
                VALUES ({placeholder}, 'admin', {placeholder}, {placeholder},
                        'remittance', {placeholder}, {details_placeholder})""",
            (
                str(uuid.uuid4()),
                admin.get("id"),
                "remittance_confirmed" if payload.status == "paid" else "remittance_voided",
                settlement_id,
                json.dumps({"rider_id": settlement["rider_id"], "status": payload.status}),
            ),
        )
        conn.commit()
        return settlement
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


@router.get("/rider-cod/report", dependencies=[Depends(require_admin_permission("reports:read"))])
def get_rider_cod_report(days: int = 30):
    if not 1 <= days <= 3650:
        raise HTTPException(status_code=422, detail="Days must be between 1 and 3650.")
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            """
            WITH collections AS (
                SELECT
                    p.order_id,
                    SUM(CASE
                        WHEN p.status IN ('reported', 'pending', 'under_review', 'disputed', 'needs_info')
                            THEN p.amount
                        ELSE 0
                    END) AS reported_received,
                    SUM(CASE
                        WHEN p.status IN ('verified', 'paid', 'completed', 'succeeded')
                            THEN COALESCE(p.verified_amount, p.amount)
                        ELSE 0
                    END) AS amount_received,
                    SUM(CASE
                        WHEN p.status IN ('verified', 'paid', 'completed', 'succeeded') AND p.amount > 0 THEN
                            (CASE
                                WHEN COALESCE(p.cash_amount, 0) = 0 AND COALESCE(p.online_amount, 0) = 0
                                     AND p.method IN ('cod', 'cash') THEN p.amount
                                ELSE COALESCE(p.cash_amount, 0)
                            END) * COALESCE(p.verified_amount, p.amount) / p.amount
                        ELSE 0
                    END) AS cash_received,
                    SUM(CASE
                        WHEN p.status IN ('verified', 'paid', 'completed', 'succeeded') AND p.amount > 0 THEN
                            (CASE
                                WHEN COALESCE(p.cash_amount, 0) = 0 AND COALESCE(p.online_amount, 0) = 0
                                     AND p.method IN ('online', 'qr', 'esewa', 'khalti', 'fonepay') THEN p.amount
                                ELSE COALESCE(p.online_amount, 0)
                            END) * COALESCE(p.verified_amount, p.amount) / p.amount
                        ELSE 0
                    END) AS online_received
                FROM payments p
                WHERE p.status IN ('reported', 'pending', 'under_review', 'disputed', 'needs_info',
                                   'verified', 'paid', 'completed', 'succeeded')
                GROUP BY p.order_id
            )
            SELECT
                COUNT(*) AS order_count,
                COALESCE(SUM(o.total), 0) AS total_payable,
                COALESCE(SUM(COALESCE(c.reported_received, 0)), 0) AS reported_received,
                COALESCE(SUM(COALESCE(c.amount_received, 0)), 0) AS verified_received,
                COALESCE(SUM(COALESCE(c.amount_received, 0)), 0) AS total_received,
                COALESCE(SUM(COALESCE(c.cash_received, 0)), 0) AS cash_received,
                COALESCE(SUM(COALESCE(c.online_received, 0)), 0) AS qr_received,
                COALESCE(SUM(CASE WHEN o.payment_method IN ('esewa', 'khalti', 'fonepay') AND o.payment_status = 'paid' AND c.order_id IS NULL THEN o.total ELSE 0 END), 0) AS direct_online_received,
                COALESCE(SUM(COALESCE(o.remaining_due, o.total)), 0) AS customer_due
            FROM orders o
            LEFT JOIN collections c ON c.order_id = o.id
            WHERE COALESCE(o.source, 'website') = 'website'
              AND o.status <> 'cancelled'
              AND o.created_at >= CURRENT_TIMESTAMP - (%s * INTERVAL '1 day')
            """,
            (days,),
        )
        summary = _row_dict(cursor, cursor.fetchone())
        summary["qr_received"] = float(summary.get("qr_received") or 0) + float(summary.get("direct_online_received") or 0)
        summary["total_received"] = float(summary.get("total_received") or 0) + float(summary.get("direct_online_received") or 0)
        cursor.execute(
            """
            SELECT COALESCE(SUM(CASE WHEN s.status = 'paid' THEN i.cash_amount ELSE 0 END), 0) AS cash_remitted,
                   COALESCE(SUM(CASE WHEN s.status = 'paid' THEN i.online_amount ELSE 0 END), 0) AS qr_remitted,
                   COALESCE(SUM(CASE WHEN s.status = 'pending' THEN i.cash_amount ELSE 0 END), 0) AS cash_remittance_pending,
                   COALESCE(SUM(CASE WHEN s.status = 'pending' THEN i.online_amount ELSE 0 END), 0) AS qr_remittance_pending
            FROM rider_cod_settlement_items i
            JOIN rider_cod_settlements s ON s.id = i.settlement_id
            WHERE s.status IN ('pending', 'paid')
              AND s.settlement_date >= CURRENT_DATE - (%s * INTERVAL '1 day')
            """,
            (days,),
        )
        summary.update(_row_dict(cursor, cursor.fetchone()))
        cursor.execute(
            """
            SELECT COALESCE(SUM(p.verified_amount), 0) AS rider_collected
            FROM payments p
            JOIN orders o ON o.id = p.order_id
            WHERE p.rider_id IS NOT NULL
              AND o.payment_method = 'cod'
              AND COALESCE(o.source, 'website') = 'website'
              AND o.status <> 'cancelled'
              AND p.status IN ('verified', 'paid', 'completed', 'succeeded')
              AND p.verified_amount > 0
              AND o.created_at >= CURRENT_TIMESTAMP - (%s * INTERVAL '1 day')
            """,
            (days,),
        )
        summary["rider_collected"] = float(_row_dict(cursor, cursor.fetchone()).get("rider_collected") or 0)
        cursor.execute(
            """
            SELECT COALESCE(SUM(p.amount), 0) AS rider_reported
            FROM payments p
            JOIN orders o ON o.id = p.order_id
            WHERE p.rider_id IS NOT NULL
              AND o.payment_method = 'cod'
              AND COALESCE(o.source, 'website') = 'website'
              AND o.status <> 'cancelled'
              AND p.status IN ('reported', 'pending', 'under_review', 'disputed', 'needs_info')
              AND o.created_at >= CURRENT_TIMESTAMP - (%s * INTERVAL '1 day')
            """,
            (days,),
        )
        summary["rider_reported"] = float(_row_dict(cursor, cursor.fetchone()).get("rider_reported") or 0)
        cursor.execute("""
            WITH rider_collections AS (
                SELECT p.rider_id,
                    SUM(CASE
                        WHEN p.amount > 0 THEN
                            (CASE
                                WHEN COALESCE(p.cash_amount, 0) = 0 AND COALESCE(p.online_amount, 0) = 0
                                     AND p.method IN ('cod', 'cash') THEN p.amount
                                ELSE COALESCE(p.cash_amount, 0)
                            END) * p.verified_amount / p.amount
                        ELSE 0
                    END) AS cash_collected,
                    SUM(CASE
                        WHEN p.amount > 0 THEN
                            (CASE
                                WHEN COALESCE(p.cash_amount, 0) = 0 AND COALESCE(p.online_amount, 0) = 0
                                     AND p.method IN ('online', 'qr', 'esewa', 'khalti', 'fonepay') THEN p.amount
                                ELSE COALESCE(p.online_amount, 0)
                            END) * p.verified_amount / p.amount
                        ELSE 0
                    END) AS qr_collected
                FROM payments p
                JOIN orders o ON o.id = p.order_id
                WHERE p.rider_id IS NOT NULL
                  AND o.payment_method = 'cod'
                  AND COALESCE(o.source, 'website') = 'website'
                  AND o.status <> 'cancelled'
                  AND p.status IN ('verified', 'paid', 'completed', 'succeeded')
                  AND p.verified_amount > 0
                GROUP BY p.rider_id
            ),
            rider_remittances AS (
                SELECT s.rider_id,
                    SUM(CASE WHEN s.status = 'paid' THEN i.cash_amount ELSE 0 END) AS cash_remitted,
                    SUM(CASE WHEN s.status = 'paid' THEN i.online_amount ELSE 0 END) AS qr_remitted,
                    SUM(CASE WHEN s.status = 'pending' THEN i.cash_amount ELSE 0 END) AS cash_remittance_pending,
                    SUM(CASE WHEN s.status = 'pending' THEN i.online_amount ELSE 0 END) AS qr_remittance_pending
                FROM rider_cod_settlements s
                JOIN rider_cod_settlement_items i ON i.settlement_id = s.id
                WHERE s.status IN ('pending', 'paid')
                GROUP BY s.rider_id
            )
            SELECT r.id AS rider_id, r.name AS rider_name,
                COALESCE(c.cash_collected, 0) AS cash_collected,
                COALESCE(c.qr_collected, 0) AS qr_collected,
                COALESCE(m.cash_remitted, 0) AS cash_remitted,
                COALESCE(m.qr_remitted, 0) AS qr_remitted,
                COALESCE(m.cash_remittance_pending, 0) AS cash_remittance_pending,
                COALESCE(m.qr_remittance_pending, 0) AS qr_remittance_pending,
                GREATEST(
                    COALESCE(c.cash_collected, 0) + COALESCE(c.qr_collected, 0)
                    - COALESCE(m.cash_remitted, 0) - COALESCE(m.qr_remitted, 0),
                    0
                ) AS balance_due
            FROM rider_credentials r
            LEFT JOIN rider_collections c ON c.rider_id = r.id
            LEFT JOIN rider_remittances m ON m.rider_id = r.id
            WHERE c.rider_id IS NOT NULL OR m.rider_id IS NOT NULL
            ORDER BY r.name
        """)
        summary["rider_balances"] = [_row_dict(cursor, row) for row in cursor.fetchall()]
        cursor.execute("""
            SELECT rider_id, COALESCE(SUM(approved_amount), 0) AS approved_deductions
            FROM rider_deduction_requests
            WHERE status = 'approved'
            GROUP BY rider_id
        """)
        deductions_by_rider = {
            entry["rider_id"]: float(entry.get("approved_deductions") or 0)
            for entry in (_row_dict(cursor, row) for row in cursor.fetchall())
        }
        for rider_balance in summary["rider_balances"]:
            deduction = deductions_by_rider.get(rider_balance["rider_id"], 0)
            rider_balance["approved_deductions"] = deduction
            rider_balance["balance_due"] = max(0, float(rider_balance.get("balance_due") or 0) - deduction)
        summary["rider_due"] = sum(float(rider.get("balance_due") or 0) for rider in summary["rider_balances"])
        return summary
    finally:
        cursor.close()
        conn.close()


@router.get("/finance-entries", dependencies=[Depends(require_any_admin_permission("reports:read", "finance:write"))])
def list_finance_entries():
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT * FROM finance_entries ORDER BY created_at DESC")
        return [_row_dict(cursor, row) for row in cursor.fetchall()]
    finally:
        cursor.close()
        conn.close()


@router.post("/finance-entries", status_code=status.HTTP_201_CREATED)
def create_finance_entry(payload: FinanceEntryCreate, admin: dict = Depends(require_admin_permission("finance:write"))):
    entry_id = str(uuid.uuid4())
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            """
            INSERT INTO finance_entries
                (id, entry_type, category, description, amount, due_date, reference, notes, created_by)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING *
            """,
            (entry_id, payload.entry_type, payload.category.strip(), payload.description.strip(),
             payload.amount, payload.due_date, payload.reference, payload.notes, admin.get("id")),
        )
        entry = _row_dict(cursor, cursor.fetchone())
        _audit(cursor, is_postgres(conn), admin, "created", "finance_entry", entry_id, {
            "entry_type": payload.entry_type,
            "amount": payload.amount,
        })
        conn.commit()
        return entry
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


@router.patch("/finance-entries/{entry_id}/status")
def update_finance_entry_status(entry_id: str, payload: FinanceEntryStatusUpdate, admin: dict = Depends(require_admin_permission("finance:write"))):
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            "UPDATE finance_entries SET status = %s, updated_at = CURRENT_TIMESTAMP WHERE id = %s AND status = 'open' RETURNING *",
            (payload.status, entry_id),
        )
        row = cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Open finance entry not found.")
        entry = _row_dict(cursor, row)
        _audit(cursor, is_postgres(conn), admin, "status_changed", "finance_entry", entry_id, {"to": payload.status})
        conn.commit()
        return entry
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


@router.get("/audit-log", dependencies=[Depends(require_any_admin_permission("settings:read", "orders:read", "finance:write"))])
def get_admin_audit_log(limit: int = 200):
    if not 1 <= limit <= 1000:
        raise HTTPException(status_code=422, detail="Limit must be between 1 and 1000.")
    conn = get_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("SELECT * FROM admin_audit_log ORDER BY created_at DESC LIMIT %s", (limit,))
        rows = [_row_dict(cursor, row) for row in cursor.fetchall()]
        for row in rows:
            if isinstance(row.get("details"), str):
                row["details"] = json.loads(row["details"])
        return rows
    finally:
        cursor.close()
        conn.close()


@router.get(
    "/financial-audit-events",
    dependencies=[Depends(require_any_admin_permission("reports:read", "finance:write"))],
)
def list_financial_audit_events(
    limit: int = 200,
    entity_type: Optional[str] = None,
    entity_id: Optional[str] = None,
):
    if not 1 <= limit <= 1000:
        raise HTTPException(status_code=422, detail="Limit must be between 1 and 1000.")
    conn = get_connection()
    cursor = conn.cursor()
    placeholder = "%s" if is_postgres(conn) else "?"
    clauses, params = [], []
    if entity_type is not None:
        clauses.append(f"entity_type = {placeholder}")
        params.append(entity_type)
    if entity_id is not None:
        clauses.append(f"entity_id = {placeholder}")
        params.append(entity_id)
    where_sql = f" WHERE {' AND '.join(clauses)}" if clauses else ""
    try:
        cursor.execute(
            f"""SELECT id, actor_type, actor_id, event_type, entity_type, entity_id, details, created_at
                FROM financial_audit_events{where_sql}
                ORDER BY created_at DESC LIMIT {placeholder}""",
            tuple(params + [limit]),
        )
        events = [_row_dict(cursor, row) for row in cursor.fetchall()]
        for event in events:
            if isinstance(event.get("details"), str):
                event["details"] = json.loads(event["details"])
        return {"items": events}
    finally:
        cursor.close()
        conn.close()
