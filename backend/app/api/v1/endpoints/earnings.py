import uuid
from typing import Optional, List
from fastapi import APIRouter, HTTPException, status, Request, Depends
from datetime import datetime

from app.db.database import fetch_earnings_by_rider, save_earning
from app.models.earning import EarningCreate, EarningResponse
from app.middleware.rate_limiter import limiter, get_rate_limit
from app.middleware.auth import get_current_rider, require_admin_permission

router = APIRouter(prefix="/earnings", tags=["earnings"])


@router.get("/rider/{rider_id}", response_model=List[EarningResponse])
@limiter.limit(get_rate_limit("general"))
def get_rider_earnings(
    request: Request,
    rider_id: str,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    rider: dict = Depends(get_current_rider),
):
    """
    Get earnings for a specific rider, optionally filtered by date range.
    Date format: YYYY-MM-DD
    """
    if rider["id"] != rider_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only view your own earnings.")
    try:
        earnings = fetch_earnings_by_rider(rider_id, start_date, end_date)
        return earnings
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch earnings: {str(e)}"
        )


@router.post("", response_model=EarningResponse, dependencies=[Depends(require_admin_permission("payments:write"))])
@limiter.limit(get_rate_limit("general"))
def create_earning(request: Request, payload: EarningCreate):
    """
    Create a new earning record.
    Automatically updates the rider's total_earnings field.
    Called when an order is marked as delivered.
    """
    earning_data = payload.model_dump()
    earning_data["id"] = str(uuid.uuid4())
    
    try:
        saved_earning = save_earning(earning_data)
        return saved_earning
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create earning record: {str(e)}"
        )


@router.get("/rider/{rider_id}/total")
@limiter.limit(get_rate_limit("general"))
def get_rider_total_earnings(request: Request, rider_id: str, rider: dict = Depends(get_current_rider)):
    """Get total earnings for a rider (sum of all earnings)."""
    from app.db.database import fetch_rider_by_id
    
    if rider["id"] != rider_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only view your own earnings.")
    rider_record = fetch_rider_by_id(rider_id)
    if not rider_record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Rider with ID '{rider_id}' not found."
        )
    
    return {
        "rider_id": rider_id,
        "total_earnings": rider_record.get("total_earnings", 0)
    }


@router.get("/me/collections")
@limiter.limit(get_rate_limit("general"))
def get_rider_collection_ledger(request: Request, rider: dict = Depends(get_current_rider)):
    """List this rider's delivered COD payment reports and their remittance state."""
    from app.db.database import get_connection, is_postgres

    conn = get_connection()
    cursor = conn.cursor()
    placeholder = "%s" if is_postgres(conn) else "?"
    try:
        cursor.execute(
            f"""SELECT p.id AS payment_id, p.order_id, o.order_number, o.total AS order_total,
                       o.remaining_due, p.amount AS reported_amount, p.cash_amount, p.online_amount,
                       p.online_provider, p.method, p.status, p.verified_amount, p.reference, p.tip_amount,
                       p.created_at AS collected_at,
                       COALESCE(r.cash_reserved, 0) AS cash_remittance_pending,
                       COALESCE(r.online_reserved, 0) AS online_remittance_pending,
                       COALESCE(r.cash_remitted, 0) AS cash_remitted,
                       COALESCE(r.online_remitted, 0) AS online_remitted
                FROM payments p
                JOIN orders o ON o.id = p.order_id
                LEFT JOIN (
                    SELECT i.order_id,
                        SUM(CASE WHEN s.status = 'pending' THEN i.cash_amount ELSE 0 END) AS cash_reserved,
                        SUM(CASE WHEN s.status = 'pending' THEN i.online_amount ELSE 0 END) AS online_reserved,
                        SUM(CASE WHEN s.status = 'paid' THEN i.cash_amount ELSE 0 END) AS cash_remitted,
                        SUM(CASE WHEN s.status = 'paid' THEN i.online_amount ELSE 0 END) AS online_remitted
                    FROM rider_cod_settlement_items i
                    JOIN rider_cod_settlements s ON s.id = i.settlement_id
                    WHERE s.rider_id = {placeholder}
                    GROUP BY i.order_id
                ) r ON r.order_id = p.order_id
                WHERE p.rider_id = {placeholder}
                  AND o.rider_id = {placeholder}
                  AND o.status = 'delivered'
                  AND o.payment_method = 'cod'
                  AND COALESCE(o.source, 'website') = 'website'
                ORDER BY p.created_at DESC, o.order_number DESC""",
            (rider["id"], rider["id"], rider["id"]),
        )
        return {"items": [
            dict(row) if isinstance(row, dict)
            else dict(zip([column[0] for column in cursor.description], row))
            for row in cursor.fetchall()
        ]}
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to load COD collection history: {str(e)}",
        )
    finally:
        cursor.close()
        conn.close()


@router.get("/me/tips")
@limiter.limit(get_rate_limit("general"))
def get_rider_tips(
    request: Request,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    rider: dict = Depends(get_current_rider),
):
    """Return tip totals for the authenticated rider within an optional date range."""
    from app.db.database import get_connection, is_postgres

    if start_date is not None and end_date is not None and end_date <= start_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="End date must be later than start date.",
        )

    conn = get_connection()
    cursor = conn.cursor()
    postgres = is_postgres(conn)
    placeholder = "%s" if postgres else "?"
    clauses = [f"rider_id = {placeholder}"]
    params = [rider["id"]]
    if start_date is not None:
        clauses.append(
            f"created_at >= {placeholder}" if postgres
            else f"datetime(created_at) >= datetime({placeholder})"
        )
        params.append(start_date if postgres else start_date.isoformat())
    if end_date is not None:
        clauses.append(
            f"created_at < {placeholder}" if postgres
            else f"datetime(created_at) < datetime({placeholder})"
        )
        params.append(end_date if postgres else end_date.isoformat())
    try:
        cursor.execute(
            f"""SELECT COALESCE(SUM(tip_amount), 0) AS total, COUNT(*) AS entries
                FROM payments
                WHERE {' AND '.join(clauses)} AND tip_amount > 0""",
            tuple(params),
        )
        row = cursor.fetchone()
        if isinstance(row, dict):
            total = float(row.get("total") or 0)
            entries = int(row.get("entries") or 0)
        else:
            total = float(row[0] or 0) if row else 0
            entries = int(row[1] or 0) if row else 0
        return {"rider_id": rider["id"], "total": total, "entries": entries}
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to load rider tips: {str(e)}",
        )
    finally:
        cursor.close()
        conn.close()


@router.get("/rider/{rider_id}/cash-on-hand")
@limiter.limit(get_rate_limit("general"))
def get_rider_cash_on_hand(request: Request, rider_id: str, rider: dict = Depends(get_current_rider)):
    """Return verified COD liability separately from reported collections awaiting review."""
    from app.db.database import get_connection, is_postgres
    from datetime import datetime
    
    if rider["id"] != rider_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only view your own earnings.")
    conn = None
    cursor = None
    try:
        conn = get_connection()
        cursor = conn.cursor()
        
        placeholder = "%s" if is_postgres(conn) else "?"
        cursor.execute(f"""
            WITH collections AS (
                SELECT p.order_id,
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
                    END) AS online_collected
                FROM payments p
                JOIN orders o ON o.id = p.order_id
                WHERE p.rider_id = {placeholder}
                  AND p.status IN ('verified', 'paid', 'completed', 'succeeded')
                  AND p.verified_amount > 0
                  AND o.status = 'delivered'
                  AND o.payment_method = 'cod'
                  AND COALESCE(o.source, 'website') = 'website'
                GROUP BY p.order_id
            ),
            remittances AS (
                SELECT i.order_id,
                    SUM(CASE WHEN s.status = 'pending' THEN i.cash_amount ELSE 0 END) AS cash_reserved,
                    SUM(CASE WHEN s.status = 'pending' THEN i.online_amount ELSE 0 END) AS online_reserved,
                    SUM(CASE WHEN s.status = 'paid' THEN i.cash_amount ELSE 0 END) AS cash_remitted,
                    SUM(CASE WHEN s.status = 'paid' THEN i.online_amount ELSE 0 END) AS online_remitted
                FROM rider_cod_settlement_items i
                JOIN rider_cod_settlements s ON s.id = i.settlement_id
                WHERE s.rider_id = {placeholder}
                GROUP BY i.order_id
            )
            SELECT
                COALESCE(SUM(CASE WHEN c.cash_collected - COALESCE(r.cash_remitted, 0) - COALESCE(r.cash_reserved, 0) > 0
                    THEN c.cash_collected - COALESCE(r.cash_remitted, 0) - COALESCE(r.cash_reserved, 0) ELSE 0 END), 0) AS cash_on_hand,
                COALESCE(SUM(CASE WHEN c.online_collected - COALESCE(r.online_remitted, 0) - COALESCE(r.online_reserved, 0) > 0
                    THEN c.online_collected - COALESCE(r.online_remitted, 0) - COALESCE(r.online_reserved, 0) ELSE 0 END), 0) AS online_on_hand,
                COALESCE(SUM(COALESCE(r.cash_reserved, 0)), 0) AS cash_remittance_pending,
                COALESCE(SUM(COALESCE(r.online_reserved, 0)), 0) AS online_remittance_pending,
                COALESCE(SUM(COALESCE(r.cash_remitted, 0)), 0) AS cash_remitted,
                COALESCE(SUM(COALESCE(r.online_remitted, 0)), 0) AS online_remitted
            FROM collections c
            LEFT JOIN remittances r ON r.order_id = c.order_id
        """, (rider_id, rider_id))
        result = cursor.fetchone()
        if isinstance(result, dict):
            cash_on_hand = float(result.get("cash_on_hand") or 0)
            online_on_hand = float(result.get("online_on_hand") or 0)
        else:
            cash_on_hand = float(result[0] or 0) if result else 0
            online_on_hand = float(result[1] or 0) if result else 0
        remittance_data = (
            {key: float(result.get(key) or 0) for key in (
                "cash_remittance_pending", "online_remittance_pending", "cash_remitted", "online_remitted"
            )}
            if isinstance(result, dict)
            else {
                "cash_remittance_pending": float(result[2] or 0) if result else 0,
                "online_remittance_pending": float(result[3] or 0) if result else 0,
                "cash_remitted": float(result[4] or 0) if result else 0,
                "online_remitted": float(result[5] or 0) if result else 0,
            }
        )
        cursor.execute(f"""
            SELECT
                COALESCE(SUM(CASE
                    WHEN COALESCE(p.cash_amount, 0) = 0 AND COALESCE(p.online_amount, 0) = 0
                         AND p.method IN ('cod', 'cash') THEN p.amount
                    ELSE COALESCE(p.cash_amount, 0)
                END), 0) AS cash_awaiting_review,
                COALESCE(SUM(CASE
                    WHEN COALESCE(p.cash_amount, 0) = 0 AND COALESCE(p.online_amount, 0) = 0
                         AND p.method IN ('online', 'qr', 'esewa', 'khalti', 'fonepay') THEN p.amount
                    ELSE COALESCE(p.online_amount, 0)
                END), 0) AS online_awaiting_review
            FROM payments p
            JOIN orders o ON o.id = p.order_id
            WHERE p.rider_id = {placeholder}
              AND p.status IN ('reported', 'pending', 'under_review', 'disputed', 'needs_info')
              AND o.status = 'delivered'
              AND o.payment_method = 'cod'
              AND COALESCE(o.source, 'website') = 'website'
        """, (rider_id,))
        awaiting_row = cursor.fetchone()
        if isinstance(awaiting_row, dict):
            awaiting_review = {
                "cash_awaiting_review": float(awaiting_row.get("cash_awaiting_review") or 0),
                "online_awaiting_review": float(awaiting_row.get("online_awaiting_review") or 0),
            }
        else:
            awaiting_review = {
                "cash_awaiting_review": float(awaiting_row[0] or 0) if awaiting_row else 0,
                "online_awaiting_review": float(awaiting_row[1] or 0) if awaiting_row else 0,
            }
        cursor.execute(
            f"""SELECT COALESCE(SUM(approved_amount), 0) AS approved_deductions
                FROM rider_deduction_requests
                WHERE rider_id = {placeholder} AND status = 'approved'""",
            (rider_id,),
        )
        deduction_row = cursor.fetchone()
        approved_deductions = (
            float(deduction_row.get("approved_deductions") or 0)
            if isinstance(deduction_row, dict)
            else float(deduction_row[0] or 0)
        )
        return {
            "rider_id": rider_id,
            "cash_on_hand": cash_on_hand,
            "online_on_hand": online_on_hand,
            **remittance_data,
            **awaiting_review,
            "approved_deductions": approved_deductions,
            "total_unsettled": max(0, cash_on_hand + online_on_hand - approved_deductions),
            "as_of": datetime.now().isoformat()
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to calculate cash on hand: {str(e)}"
        )
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()
