import uuid
from typing import Optional, List
from fastapi import APIRouter, HTTPException, status, Request, Depends

from app.core.security import get_password_hash
from app.db.database import (
    fetch_all_riders,
    fetch_rider_by_id,
    fetch_rider_by_phone,
    save_rider,
    delete_rider,
    RiderHasHistoryError,
)
from app.models.rider import RiderCreate, RiderUpdate, RiderResponse
from app.middleware.rate_limiter import limiter, get_rate_limit
from app.middleware.auth import get_current_admin, get_current_rider, require_admin_permission

router = APIRouter(prefix="/riders", tags=["riders"])


@router.get("", response_model=List[RiderResponse])
@limiter.limit(get_rate_limit("general"))
def get_riders(request: Request, status: Optional[str] = None, current_admin: dict = Depends(require_admin_permission("riders:read"))):
    """
    Get all riders, optionally filtered by status.
    Rate limited to 50 requests per minute.
    """
    try:
        riders = fetch_all_riders(status=status)
        return riders
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch riders: {str(e)}"
        )


@router.get("/me")
@limiter.limit(get_rate_limit("general"))
def get_current_rider_profile(request: Request, current_rider: dict = Depends(get_current_rider)):
    """Return the authenticated rider's profile and server-backed availability."""
    rider = fetch_rider_by_id(current_rider["id"])
    if not rider:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Rider account was not found.",
        )
    rider.pop("password_hash", None)
    return rider


@router.get("/{rider_id}", response_model=RiderResponse)
@limiter.limit(get_rate_limit("admin"))
def get_rider(request: Request, rider_id: str, current_admin: dict = Depends(get_current_admin)):
    """Get a specific rider by ID. Admin-only. Rate limited to 50 requests per minute."""
    try:
        rider = fetch_rider_by_id(rider_id)
        if not rider:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Rider with ID '{rider_id}' not found."
            )
        # Remove password hash before returning
        rider.pop("password_hash", None)
        return rider
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch rider: {str(e)}"
        )


@router.post("", response_model=RiderResponse, dependencies=[Depends(require_admin_permission("riders:write"))])
@limiter.limit(get_rate_limit("admin"))
def create_rider(request: Request, payload: RiderCreate, current_admin: dict = Depends(get_current_admin)):
    """
    Create a new rider credential.
    Password is automatically hashed before storage.
    Admin-only endpoint. Rate limited to 50 requests per minute.
    """
    # Check if rider with this phone already exists
    existing = fetch_rider_by_phone(payload.phone_number)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Rider with phone number '{payload.phone_number}' already exists."
        )

    # Hash the password
    password_hash = get_password_hash(payload.password)

    # Create rider data
    from datetime import datetime
    now = datetime.now().isoformat()
    rider_data = {
        "id": str(uuid.uuid4()),
        "phone_number": payload.phone_number,
        "password_hash": password_hash,
        "name": payload.name,
        "vehicle_type": payload.vehicle_type,
        "vehicle_number": payload.vehicle_number,
        "status": payload.status,
        "is_admin": payload.is_admin,
        "is_available": payload.is_available,
        "total_earnings": 0,
        "created_at": now,
        "updated_at": now
    }

    try:
        saved_rider = save_rider(rider_data)
        # Return without password hash
        saved_rider.pop("password_hash", None)
        # Ensure timestamp fields are present
        if "created_at" not in saved_rider:
            saved_rider["created_at"] = now
        if "updated_at" not in saved_rider:
            saved_rider["updated_at"] = now
        return saved_rider
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create rider: {str(e)}"
        )


@router.put("/{rider_id}", response_model=RiderResponse, dependencies=[Depends(require_admin_permission("riders:write"))])
@limiter.limit(get_rate_limit("admin"))
def update_rider(request: Request, rider_id: str, payload: RiderUpdate, current_admin: dict = Depends(get_current_admin)):
    """Update an existing rider's details. Rate limited to 50 requests per minute."""
    rider = fetch_rider_by_id(rider_id)
    if not rider:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Rider with ID '{rider_id}' not found."
        )

    # Prepare update data
    update_data = rider.copy()

    if payload.name is not None:
        update_data["name"] = payload.name
    if payload.phone_number is not None:
        existing = fetch_rider_by_phone(payload.phone_number)
        if existing and str(existing.get("id")) != str(rider_id):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Rider with phone number '{payload.phone_number}' already exists.",
            )
        update_data["phone_number"] = payload.phone_number
    if payload.vehicle_type is not None:
        update_data["vehicle_type"] = payload.vehicle_type
    if payload.vehicle_number is not None:
        update_data["vehicle_number"] = payload.vehicle_number
    if payload.status is not None:
        update_data["status"] = payload.status
    if payload.is_available is not None:
        update_data["is_available"] = payload.is_available
    if payload.is_admin is not None:
        update_data["is_admin"] = payload.is_admin
    if payload.password is not None:
        update_data["password_hash"] = get_password_hash(payload.password)

    try:
        updated_rider = save_rider(update_data)
        # Return without password hash
        updated_rider.pop("password_hash", None)
        return updated_rider
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to update rider: {str(e)}"
        )


@router.delete("/{rider_id}", dependencies=[Depends(require_admin_permission("riders:write"))])
@limiter.limit(get_rate_limit("admin"))
def delete_rider_endpoint(request: Request, rider_id: str, current_admin: dict = Depends(get_current_admin)):
    """Delete a rider by ID. Rate limited to 50 requests per minute."""
    try:
        deleted = delete_rider(rider_id)
    except RiderHasHistoryError:
        rider = fetch_rider_by_id(rider_id)
        if not rider:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Rider with ID '{rider_id}' not found."
            )
        rider["status"] = "inactive"
        rider["is_available"] = False
        try:
            save_rider(rider)
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Could not deactivate rider while retaining linked history: {str(e)}"
            ) from e
        return {
            "message": "Rider account deactivated because linked order or financial history must be retained.",
            "success": True,
            "archived": True,
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Could not delete rider credentials: {str(e)}"
        ) from e
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Rider with ID '{rider_id}' not found."
        )
    return {"message": f"Rider '{rider_id}' successfully deleted.", "success": True}


@router.put("/{rider_id}/availability", dependencies=[Depends(require_admin_permission("riders:write"))])
@limiter.limit(get_rate_limit("admin"))
def update_rider_availability(request: Request, rider_id: str, is_available: bool, current_admin: dict = Depends(get_current_admin)):
    """
    Admin-only control for rider dispatch availability.
    """
    from app.db.database import get_connection, is_postgres
    from datetime import datetime

    rider = fetch_rider_by_id(rider_id)
    if not rider:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Rider with ID '{rider_id}' not found."
        )

    conn = None
    cursor = None
    try:
        conn = get_connection()
        cursor = conn.cursor()

        # Availability is a shift preference, not the account's active status.
        if is_postgres(conn):
            query = """
                UPDATE rider_credentials 
                SET is_available = %s, updated_at = %s
                WHERE id = %s
            """
            cursor.execute(query, (is_available, datetime.now().isoformat(), rider_id))
        else:
            query = """
                UPDATE rider_credentials 
                SET is_available = ?, updated_at = ?
                WHERE id = ?
            """
            cursor.execute(query, (is_available, datetime.now().isoformat(), rider_id))

        conn.commit()
        return {
            "rider_id": rider_id,
            "is_available": is_available,
            "status": rider["status"]
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to update rider availability: {str(e)}"
        )
    finally:
        if cursor:
            cursor.close()
        if conn:
            conn.close()
