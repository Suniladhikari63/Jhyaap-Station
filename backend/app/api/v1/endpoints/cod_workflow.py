import json
import uuid
from datetime import date
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from app.db.database import get_connection, is_postgres
from app.middleware.auth import get_current_rider, require_admin_permission


router = APIRouter(tags=["cod-workflow"])


class PaymentDecision(BaseModel):
    action: Literal["verify", "reject", "dispute", "request_more_info"]
    reason: str = Field(..., min_length=2, max_length=1000)
    verified_amount: Optional[float] = Field(default=None, ge=0, le=1000000000)


class TipCreate(BaseModel):
    order_id: str = Field(..., min_length=1, max_length=120)
    amount: float = Field(..., gt=0, le=1000000)
    method: Literal["cash", "online", "card", "other"] = "cash"
    reference: Optional[str] = Field(default=None, max_length=160)
    evidence_url: Optional[str] = Field(default=None, max_length=2000)
    notes: Optional[str] = Field(default=None, max_length=1000)
    idempotency_key: str = Field(..., min_length=1, max_length=120)


class DeductionCreate(BaseModel):
    amount: float = Field(..., gt=0, le=1000000000)
    reason: str = Field(..., min_length=2, max_length=1000)
    evidence_url: Optional[str] = Field(default=None, max_length=2000)
    idempotency_key: str = Field(..., min_length=1, max_length=120)


class DeductionDecision(BaseModel):
    action: Literal["approve", "reject", "request_more_info"]
    reason: str = Field(..., min_length=2, max_length=1000)
    approved_amount: Optional[float] = Field(default=None, ge=0, le=1000000000)


class RemittanceCreate(BaseModel):
    method: Literal["cash", "online"]
    amount: float = Field(..., gt=0, le=1000000000)
    reference: Optional[str] = Field(default=None, max_length=160)
    evidence_url: Optional[str] = Field(default=None, max_length=2000)
    notes: Optional[str] = Field(default=None, max_length=1000)
    idempotency_key: str = Field(..., min_length=1, max_length=120)


def _row_dict(cursor, row):
    if isinstance(row, dict):
        return dict(row)
    return dict(zip([column[0] for column in cursor.description], row))


def _event(cursor, postgres, actor_type, actor_id, event_type, entity_type, entity_id, details):
    placeholder = "%s" if postgres else "?"
    details_param = f"{placeholder}::jsonb" if postgres else placeholder
    cursor.execute(
        f"""INSERT INTO financial_audit_events
            (id, actor_type, actor_id, event_type, entity_type, entity_id, details)
            VALUES ({placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder}, {details_param})""",
        (
            str(uuid.uuid4()),
            actor_type,
            actor_id,
            event_type,
            entity_type,
            entity_id,
            json.dumps(details, default=str),
        ),
    )


@router.get("/admin-operations/payments")
def list_payment_records(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    method: Optional[str] = None,
    order_id: Optional[str] = None,
    rider_id: Optional[str] = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    admin: dict = Depends(require_admin_permission("payments:write")),
):
    conn = get_connection()
    cursor = conn.cursor()
    placeholder = "%s" if is_postgres(conn) else "?"
    try:
        clauses = []
        params = []
        for column, value in (("p.status", status_filter), ("p.method", method), ("p.order_id", order_id), ("p.rider_id", rider_id)):
            if value is not None:
                clauses.append(f"{column} = {placeholder}")
                params.append(value)
        where_sql = f" WHERE {' AND '.join(clauses)}" if clauses else ""
        cursor.execute(
            f"SELECT COUNT(*) AS total FROM payments p{where_sql}",
            tuple(params),
        )
        total = int(_row_dict(cursor, cursor.fetchone())["total"])
        cursor.execute(
            f"""SELECT p.*, o.order_number, o.payment_status AS order_payment_status,
                       o.remaining_due, o.total AS order_total, r.name AS rider_name
                FROM payments p
                JOIN orders o ON o.id = p.order_id
                LEFT JOIN rider_credentials r ON r.id = p.rider_id
                {where_sql}
                ORDER BY p.created_at DESC, p.id
                LIMIT {placeholder} OFFSET {placeholder}""",
            tuple(params + [limit, offset]),
        )
        return {"items": [_row_dict(cursor, row) for row in cursor.fetchall()], "total": total}
    finally:
        cursor.close()
        conn.close()


@router.post("/admin-operations/payments/{payment_id}/decision")
def decide_payment(
    payment_id: str,
    payload: PaymentDecision,
    admin: dict = Depends(require_admin_permission("payments:write")),
):
    conn = get_connection()
    cursor = conn.cursor()
    postgres = is_postgres(conn)
    placeholder = "%s" if postgres else "?"
    lock_clause = " FOR UPDATE" if postgres else ""
    try:
        cursor.execute(
            f"SELECT * FROM payments WHERE id = {placeholder}{lock_clause}",
            (payment_id,),
        )
        payment_row = cursor.fetchone()
        if not payment_row:
            raise HTTPException(status_code=404, detail="Payment record not found.")
        payment = _row_dict(cursor, payment_row)
        if payment["status"] in {"verified", "paid", "completed", "succeeded", "rejected"}:
            raise HTTPException(status_code=409, detail="This payment record has already received a final decision.")
        cursor.execute(
            f"SELECT id, total FROM orders WHERE id = {placeholder}{lock_clause}",
            (payment["order_id"],),
        )
        order_row = cursor.fetchone()
        if not order_row:
            raise HTTPException(status_code=404, detail="Payment order not found.")
        order = _row_dict(cursor, order_row)

        next_status = {
            "verify": "verified",
            "reject": "rejected",
            "dispute": "disputed",
            "request_more_info": "needs_info",
        }[payload.action]
        cursor.execute(
            f"""SELECT COALESCE(SUM(i.cash_amount + i.online_amount), 0) AS reserved
                FROM rider_cod_settlement_items i
                JOIN rider_cod_settlements s ON s.id = i.settlement_id
                WHERE i.order_id = {placeholder} AND s.status IN ('pending', 'paid')""",
            (payment["order_id"],),
        )
        reserved_remittance = float(_row_dict(cursor, cursor.fetchone())["reserved"] or 0)
        verified_amount = None
        if payload.action == "verify":
            reported = float(payment.get("amount") or 0)
            verified_amount = reported if payload.verified_amount is None else float(payload.verified_amount)
            if verified_amount > reported + 0.005:
                raise HTTPException(status_code=422, detail="Verified amount cannot exceed the reported payment amount.")
            cursor.execute(
                f"""SELECT COALESCE(SUM(COALESCE(verified_amount, amount)), 0) AS verified
                    FROM payments
                    WHERE order_id = {placeholder}
                      AND id <> {placeholder}
                      AND status IN ('verified', 'paid', 'completed', 'succeeded')""",
                (payment["order_id"], payment_id),
            )
            previous_verified = float(_row_dict(cursor, cursor.fetchone())["verified"] or 0)
            if previous_verified + verified_amount > float(order["total"] or 0) + 0.005:
                raise HTTPException(status_code=409, detail="Verification would exceed the order total.")
            if previous_verified + verified_amount + 0.005 < reserved_remittance:
                raise HTTPException(
                    status_code=409,
                    detail="Verified amount cannot fall below already reserved or confirmed rider remittances.",
                )
        elif payload.action == "reject":
            cursor.execute(
                f"""SELECT COALESCE(SUM(COALESCE(verified_amount, amount)), 0) AS verified
                    FROM payments WHERE order_id = {placeholder}
                      AND id <> {placeholder}
                      AND status IN ('verified', 'paid', 'completed', 'succeeded')""",
                (payment["order_id"], payment_id),
            )
            previous_verified = float(_row_dict(cursor, cursor.fetchone())["verified"] or 0)
            if previous_verified + 0.005 < reserved_remittance:
                raise HTTPException(
                    status_code=409,
                    detail="Payment cannot be rejected while rider remittances reserve its reported collection.",
                )
        cursor.execute(
            f"""UPDATE payments SET status = {placeholder}, verified_amount = {placeholder},
                       verified_by = {placeholder}, verified_at = CASE WHEN {placeholder} = 'verified' THEN CURRENT_TIMESTAMP ELSE NULL END,
                       decision_reason = {placeholder}, updated_at = CURRENT_TIMESTAMP
                WHERE id = {placeholder}""",
            (next_status, verified_amount, admin.get("id"), next_status, payload.reason, payment_id),
        )
        cursor.execute(
            f"""SELECT COALESCE(SUM(COALESCE(verified_amount, amount)), 0) AS verified
                FROM payments
                WHERE order_id = {placeholder}
                  AND status IN ('verified', 'paid', 'completed', 'succeeded')""",
            (payment["order_id"],),
        )
        paid_amount = float(_row_dict(cursor, cursor.fetchone())["verified"] or 0)
        due = max(0.0, float(order["total"] or 0) - paid_amount)
        cursor.execute(
            f"""SELECT COUNT(*) AS outstanding FROM payments
                WHERE order_id = {placeholder} AND status IN ('reported', 'pending', 'under_review', 'disputed', 'needs_info')""",
            (payment["order_id"],),
        )
        outstanding = int(_row_dict(cursor, cursor.fetchone())["outstanding"] or 0)
        order_payment_status = "paid" if due <= 0.005 else ("under_review" if outstanding else "pending")
        cursor.execute(
            f"""UPDATE orders SET remaining_due = {placeholder}, payment_status = {placeholder},
                       updated_at = CURRENT_TIMESTAMP WHERE id = {placeholder}""",
            (0 if due <= 0.005 else round(due, 2), order_payment_status, payment["order_id"]),
        )
        _event(cursor, postgres, "admin", admin.get("id"), f"payment_{payload.action}", "payment", payment_id, {
            "order_id": payment["order_id"],
            "reason": payload.reason,
            "reported_amount": payment.get("amount"),
            "verified_amount": verified_amount,
        })
        conn.commit()
        payment.update({
            "status": next_status,
            "verified_amount": verified_amount,
            "verified_by": admin.get("id"),
            "decision_reason": payload.reason,
        })
        return {
            "payment": payment,
            "order": {
                "id": payment["order_id"],
                "payment_status": order_payment_status,
                "remaining_due": 0 if due <= 0.005 else round(due, 2),
            },
        }
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


@router.post("/earnings/me/tips", status_code=status.HTTP_201_CREATED)
def submit_tip(payload: TipCreate, rider: dict = Depends(get_current_rider)):
    conn = get_connection()
    cursor = conn.cursor()
    postgres = is_postgres(conn)
    placeholder = "%s" if postgres else "?"
    try:
        cursor.execute(
            f"""SELECT id FROM rider_tips
                WHERE rider_id = {placeholder} AND idempotency_key = {placeholder}""",
            (rider["id"], payload.idempotency_key),
        )
        existing = cursor.fetchone()
        if existing:
            cursor.execute(f"SELECT * FROM rider_tips WHERE id = {placeholder}", (existing["id"] if isinstance(existing, dict) else existing[0],))
            return _row_dict(cursor, cursor.fetchone())
        cursor.execute(
            f"SELECT status, rider_id FROM orders WHERE id = {placeholder}",
            (payload.order_id,),
        )
        order_row = cursor.fetchone()
        if not order_row:
            raise HTTPException(status_code=404, detail="Order not found.")
        order = _row_dict(cursor, order_row)
        if order["rider_id"] != rider["id"] or order["status"] != "delivered":
            raise HTTPException(status_code=403, detail="Tips can only be recorded for an order delivered by this rider.")
        tip_id = str(uuid.uuid4())
        cursor.execute(
            f"""INSERT INTO rider_tips
                (id, rider_id, order_id, amount, method, reference, evidence_url, notes, status, idempotency_key)
                VALUES ({placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder},
                        {placeholder}, {placeholder}, {placeholder}, 'reported', {placeholder})""",
            (
                tip_id, rider["id"], payload.order_id, payload.amount, payload.method,
                payload.reference, payload.evidence_url, payload.notes, payload.idempotency_key,
            ),
        )
        _event(cursor, postgres, "rider", rider["id"], "tip_reported", "rider_tip", tip_id, {
            "order_id": payload.order_id,
            "amount": payload.amount,
            "method": payload.method,
        })
        conn.commit()
        return {
            "id": tip_id, "rider_id": rider["id"], "order_id": payload.order_id,
            "amount": payload.amount, "method": payload.method, "reference": payload.reference,
            "evidence_url": payload.evidence_url, "notes": payload.notes, "status": "reported",
        }
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


@router.get("/earnings/me/tips")
def list_rider_tips(rider: dict = Depends(get_current_rider)):
    conn = get_connection()
    cursor = conn.cursor()
    placeholder = "%s" if is_postgres(conn) else "?"
    try:
        cursor.execute(
            f"SELECT * FROM rider_tips WHERE rider_id = {placeholder} ORDER BY created_at DESC",
            (rider["id"],),
        )
        return {"items": [_row_dict(cursor, row) for row in cursor.fetchall()]}
    finally:
        cursor.close()
        conn.close()


@router.get("/earnings/me/deductions")
def list_rider_deductions(rider: dict = Depends(get_current_rider)):
    conn = get_connection()
    cursor = conn.cursor()
    placeholder = "%s" if is_postgres(conn) else "?"
    try:
        cursor.execute(
            f"SELECT * FROM rider_deduction_requests WHERE rider_id = {placeholder} ORDER BY created_at DESC",
            (rider["id"],),
        )
        return {"items": [_row_dict(cursor, row) for row in cursor.fetchall()]}
    finally:
        cursor.close()
        conn.close()


@router.post("/earnings/me/deductions", status_code=status.HTTP_201_CREATED)
def submit_deduction(payload: DeductionCreate, rider: dict = Depends(get_current_rider)):
    conn = get_connection()
    cursor = conn.cursor()
    postgres = is_postgres(conn)
    placeholder = "%s" if postgres else "?"
    try:
        cursor.execute(
            f"SELECT * FROM rider_deduction_requests WHERE rider_id = {placeholder} AND idempotency_key = {placeholder}",
            (rider["id"], payload.idempotency_key),
        )
        existing = cursor.fetchone()
        if existing:
            return _row_dict(cursor, existing)
        request_id = str(uuid.uuid4())
        cursor.execute(
            f"""INSERT INTO rider_deduction_requests
                (id, rider_id, requested_amount, reason, evidence_url, status, idempotency_key)
                VALUES ({placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder}, 'pending', {placeholder})""",
            (request_id, rider["id"], payload.amount, payload.reason, payload.evidence_url, payload.idempotency_key),
        )
        _event(cursor, postgres, "rider", rider["id"], "deduction_submitted", "deduction", request_id, {
            "requested_amount": payload.amount,
            "reason": payload.reason,
        })
        conn.commit()
        return {
            "id": request_id, "rider_id": rider["id"], "requested_amount": payload.amount,
            "reason": payload.reason, "evidence_url": payload.evidence_url,
            "status": "pending", "idempotency_key": payload.idempotency_key,
        }
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


@router.get("/admin-operations/deductions")
def list_deduction_requests(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    rider_id: Optional[str] = None,
    limit: int = Query(default=100, ge=1, le=500),
    admin: dict = Depends(require_admin_permission("finance:write")),
):
    conn = get_connection()
    cursor = conn.cursor()
    placeholder = "%s" if is_postgres(conn) else "?"
    clauses, params = [], []
    if status_filter is not None:
        clauses.append(f"d.status = {placeholder}")
        params.append(status_filter)
    if rider_id is not None:
        clauses.append(f"d.rider_id = {placeholder}")
        params.append(rider_id)
    where_sql = f" WHERE {' AND '.join(clauses)}" if clauses else ""
    try:
        cursor.execute(
            f"""SELECT d.*, r.name AS rider_name FROM rider_deduction_requests d
                JOIN rider_credentials r ON r.id = d.rider_id{where_sql}
                ORDER BY d.created_at DESC LIMIT {placeholder}""",
            tuple(params + [limit]),
        )
        return {"items": [_row_dict(cursor, row) for row in cursor.fetchall()]}
    finally:
        cursor.close()
        conn.close()


@router.post("/admin-operations/deductions/{request_id}/decision")
def decide_deduction(
    request_id: str,
    payload: DeductionDecision,
    admin: dict = Depends(require_admin_permission("finance:write")),
):
    conn = get_connection()
    cursor = conn.cursor()
    postgres = is_postgres(conn)
    placeholder = "%s" if postgres else "?"
    lock_clause = " FOR UPDATE" if postgres else ""
    try:
        cursor.execute(f"SELECT * FROM rider_deduction_requests WHERE id = {placeholder}{lock_clause}", (request_id,))
        row = cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Deduction request not found.")
        request_row = _row_dict(cursor, row)
        if request_row["status"] in {"approved", "rejected"}:
            raise HTTPException(status_code=409, detail="This deduction request already has a final decision.")
        status_value = {"approve": "approved", "reject": "rejected", "request_more_info": "needs_info"}[payload.action]
        approved_amount = None
        if payload.action == "approve":
            approved_amount = request_row["requested_amount"] if payload.approved_amount is None else payload.approved_amount
            if approved_amount > float(request_row["requested_amount"]) + 0.005:
                raise HTTPException(status_code=422, detail="Approved amount cannot exceed the requested amount.")
        cursor.execute(
            f"""UPDATE rider_deduction_requests
                SET status = {placeholder}, approved_amount = {placeholder}, decision_reason = {placeholder},
                    decided_by = {placeholder}, decided_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
                WHERE id = {placeholder}""",
            (status_value, approved_amount, payload.reason, admin.get("id"), request_id),
        )
        _event(cursor, postgres, "admin", admin.get("id"), f"deduction_{payload.action}", "deduction", request_id, {
            "rider_id": request_row["rider_id"],
            "requested_amount": request_row["requested_amount"],
            "approved_amount": approved_amount,
            "reason": payload.reason,
        })
        conn.commit()
        request_row.update({
            "status": status_value,
            "approved_amount": approved_amount,
            "decision_reason": payload.reason,
            "decided_by": admin.get("id"),
        })
        return {"request": request_row}
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()


@router.get("/earnings/me/remittances")
def list_rider_remittances(rider: dict = Depends(get_current_rider)):
    conn = get_connection()
    cursor = conn.cursor()
    placeholder = "%s" if is_postgres(conn) else "?"
    try:
        cursor.execute(
            f"""SELECT s.*, COALESCE(SUM(i.cash_amount), 0) AS cash_amount,
                       COALESCE(SUM(i.online_amount), 0) AS online_amount
                FROM rider_cod_settlements s
                LEFT JOIN rider_cod_settlement_items i ON i.settlement_id = s.id
                WHERE s.rider_id = {placeholder}
                GROUP BY s.id ORDER BY s.created_at DESC""",
            (rider["id"],),
        )
        return {"items": [_row_dict(cursor, row) for row in cursor.fetchall()]}
    finally:
        cursor.close()
        conn.close()


@router.post("/earnings/me/remittances", status_code=status.HTTP_201_CREATED)
def submit_rider_remittance(payload: RemittanceCreate, rider: dict = Depends(get_current_rider)):
    conn = get_connection()
    cursor = conn.cursor()
    postgres = is_postgres(conn)
    placeholder = "%s" if postgres else "?"
    lock_clause = " FOR UPDATE" if postgres else ""
    try:
        cursor.execute(f"SELECT id FROM rider_credentials WHERE id = {placeholder}{lock_clause}", (rider["id"],))
        if not cursor.fetchone():
            raise HTTPException(status_code=403, detail="Rider account no longer exists.")
        cursor.execute(
            f"SELECT * FROM rider_cod_settlements WHERE rider_id = {placeholder} AND idempotency_key = {placeholder}",
            (rider["id"], payload.idempotency_key),
        )
        existing = cursor.fetchone()
        if existing:
            return {"remittance": _row_dict(cursor, existing)}

        cursor.execute(
            f"""SELECT o.id FROM orders o
                WHERE o.rider_id = {placeholder}
                  AND o.status = 'delivered'
                  AND o.payment_method = 'cod'
                  AND COALESCE(o.source, 'website') = 'website'
                  AND EXISTS (
                      SELECT 1 FROM payments p
                      WHERE p.order_id = o.id
                        AND p.rider_id = {placeholder}
                        AND p.status IN ('verified', 'paid', 'completed', 'succeeded')
                        AND p.verified_amount > 0
                  )
                ORDER BY o.id{lock_clause}""",
            (rider["id"], rider["id"]),
        )
        cursor.fetchall()
        cursor.execute(
            f"""SELECT o.id, o.created_at,
                    SUM(
                        CASE
                            WHEN COALESCE(p.cash_amount, 0) = 0 AND COALESCE(p.online_amount, 0) = 0
                                 AND p.method IN ('cod', 'cash') THEN p.verified_amount
                            WHEN p.amount > 0 THEN COALESCE(p.cash_amount, 0) * p.verified_amount / p.amount
                            ELSE 0
                        END
                    ) AS cash_collected,
                    SUM(
                        CASE
                            WHEN COALESCE(p.cash_amount, 0) = 0 AND COALESCE(p.online_amount, 0) = 0
                                 AND p.method IN ('online', 'qr', 'esewa', 'khalti', 'fonepay') THEN p.verified_amount
                            WHEN p.amount > 0 THEN COALESCE(p.online_amount, 0) * p.verified_amount / p.amount
                            ELSE 0
                        END
                    ) AS online_collected
                FROM orders o
                JOIN payments p ON p.order_id = o.id
                WHERE o.rider_id = {placeholder}
                  AND p.rider_id = {placeholder}
                  AND o.status = 'delivered'
                  AND o.payment_method = 'cod'
                  AND COALESCE(o.source, 'website') = 'website'
                  AND p.status IN ('verified', 'paid', 'completed', 'succeeded')
                  AND p.verified_amount > 0
                GROUP BY o.id, o.created_at
                ORDER BY o.created_at, o.id""",
            (rider["id"], rider["id"]),
        )
        collection_rows = [_row_dict(cursor, row) for row in cursor.fetchall()]
        allocated = []
        available_total = 0.0
        cursor.execute(
            f"""SELECT COALESCE(SUM(approved_amount), 0) AS approved
                FROM rider_deduction_requests
                WHERE rider_id = {placeholder} AND status = 'approved'""",
            (rider["id"],),
        )
        approved_deductions = float(_row_dict(cursor, cursor.fetchone())["approved"] or 0)
        remaining = round(float(payload.amount), 2)
        for collection in collection_rows:
            cursor.execute(
                f"""SELECT COALESCE(SUM(i.cash_amount), 0) AS cash_reserved,
                           COALESCE(SUM(i.online_amount), 0) AS online_reserved
                    FROM rider_cod_settlement_items i
                    JOIN rider_cod_settlements s ON s.id = i.settlement_id
                    WHERE i.order_id = {placeholder} AND s.status IN ('pending', 'paid')""",
                (collection["id"],),
            )
            reservations = _row_dict(cursor, cursor.fetchone())
            cash_available = max(0.0, float(collection["cash_collected"] or 0) - float(reservations["cash_reserved"] or 0))
            online_available = max(0.0, float(collection["online_collected"] or 0) - float(reservations["online_reserved"] or 0))
            available_total += cash_available + online_available
            cash_allocation = min(remaining, cash_available)
            online_allocation = min(remaining - cash_allocation, online_available)
            amount = cash_allocation + online_allocation
            if amount > 0.005:
                allocated.append((collection["id"], round(cash_allocation, 2), round(online_allocation, 2)))
                remaining = round(remaining - amount, 2)
        if remaining > 0.005 or float(payload.amount) > max(0.0, available_total - approved_deductions) + 0.005:
            raise HTTPException(status_code=409, detail="Requested remittance exceeds available unremitted collections.")

        settlement_id = str(uuid.uuid4())
        cursor.execute(
            f"""INSERT INTO rider_cod_settlements
                (id, rider_id, settlement_date, reference, notes, status, method, evidence_url,
                 submitted_by, idempotency_key, submission_source)
                VALUES ({placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder},
                        'pending', {placeholder}, {placeholder}, {placeholder}, {placeholder}, 'rider')""",
            (
                settlement_id, rider["id"], date.today(), payload.reference, payload.notes,
                payload.method, payload.evidence_url, rider["id"], payload.idempotency_key,
            ),
        )
        for order_id, cash_amount, online_amount in allocated:
            cursor.execute(
                f"""INSERT INTO rider_cod_settlement_items
                    (id, settlement_id, order_id, cash_amount, online_amount)
                    VALUES ({placeholder}, {placeholder}, {placeholder}, {placeholder}, {placeholder})""",
                (
                    str(uuid.uuid4()), settlement_id, order_id,
                    cash_amount,
                    online_amount,
                ),
            )
        _event(cursor, postgres, "rider", rider["id"], "remittance_submitted", "remittance", settlement_id, {
            "method": payload.method,
            "amount": payload.amount,
            "reference": payload.reference,
            "order_count": len(allocated),
            "allocations": [
                {"order_id": order_id, "cash_amount": cash_amount, "online_amount": online_amount}
                for order_id, cash_amount, online_amount in allocated
            ],
        })
        conn.commit()
        return {
            "remittance": {
                "id": settlement_id, "rider_id": rider["id"], "status": "pending",
                "method": payload.method, "amount": round(float(payload.amount), 2),
                "reference": payload.reference, "evidence_url": payload.evidence_url,
                "notes": payload.notes, "items": [
                    {
                        "order_id": order_id,
                        "cash_amount": cash_amount,
                        "online_amount": online_amount,
                        "amount": round(cash_amount + online_amount, 2),
                    }
                    for order_id, cash_amount, online_amount in allocated
                ],
            }
        }
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()
