from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel, Field
from typing import Literal, Optional
import math
from datetime import datetime, timezone
from app.middleware.auth import get_current_customer, get_current_rider, get_optional_customer, require_admin_permission

router = APIRouter(prefix="/tracking", tags=["tracking"])
ACTIVE_DELIVERY_STATUSES = {"accepted", "picked_up"}

# Fast cache for low-latency REST responses; Supabase is the durable source
active_tracking_data = {}
arrival_notifications_sent = set()


def persist_tracking_location(order_id: str, location: dict) -> bool:
    """Persist the latest location while retaining REST's fast in-memory cache."""
    try:
        from app.db.supabase_client import get_supabase_client
        payload = {
            "order_id": order_id,
            "lat": float(location["lat"]),
            "lng": float(location["lng"]),
            "heading": float(location.get("heading") or 0),
            "status": location.get("status", "driving"),
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }
        get_supabase_client().table("live_tracking_locations").upsert(payload, on_conflict="order_id").execute()
        location["updated_at"] = payload["updated_at"]
        return True
    except Exception as error:
        print(f"Failed to persist tracking location for {order_id}: {error}")
        return False

class LocationUpdate(BaseModel):
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lng: Optional[float] = Field(default=None, ge=-180, le=180)
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    heading: Optional[float] = Field(default=0, ge=0, le=360)
    speed: Optional[float] = Field(default=0, ge=0)
    accuracy: Optional[float] = Field(default=0, ge=0)
    status: Literal["driving", "near_customer", "arrived"] = "driving"

    def normalized(self) -> dict:
        """Return a tracking dict using canonical lat/lng keys."""
        lat = self.lat if self.lat is not None else self.latitude
        lng = self.lng if self.lng is not None else self.longitude
        if lat is None or lng is None:
            raise ValueError("Either lat/lng or latitude/longitude must be provided.")
        values = (lat, lng, self.heading or 0, self.speed or 0, self.accuracy or 0)
        if not all(math.isfinite(value) for value in values):
            raise ValueError("GPS values must be finite numbers.")
        return {
            "lat": float(lat),
            "lng": float(lng),
            "heading": float(self.heading or 0),
            "speed": float(self.speed or 0),
            "accuracy": float(self.accuracy or 0),
            "status": self.status,
        }

@router.get("/{order_id}/location")
async def get_rider_location(
    order_id: str,
    access_token: Optional[str] = Query(default=None, max_length=2048),
    customer: Optional[dict] = Depends(get_optional_customer),
):
    """
    REST Endpoint: Customer app calls this every 3 seconds to get the rider's current GPS.
    """
    from app.db.database import fetch_order_by_id
    from app.services.order_access import has_order_email_access
    order = fetch_order_by_id(order_id)
    customer_is_owner = customer and order and order.get("customer_id") == customer["customer_id"]
    email_link_is_valid = order and has_order_email_access(access_token, order)
    if not order or (not customer_is_owner and not email_link_is_valid):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    if order.get("status") not in ACTIVE_DELIVERY_STATUSES:
        return {"status": "stopped", "message": "Live tracking ended when this delivery stopped."}
    return get_tracking_location(order_id, order.get("updated_at"))

@router.get("/{order_id}/location/admin")
async def get_admin_rider_location(order_id: str, admin: dict = Depends(require_admin_permission("orders:read"))):
    """Allow authorized order viewers to inspect the assigned rider's latest location."""
    from app.db.database import fetch_order_by_id
    order = fetch_order_by_id(order_id)
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    if order.get("status") not in ACTIVE_DELIVERY_STATUSES:
        return {"status": "stopped", "message": "Live tracking is not active for this order."}
    return get_tracking_location(order_id, order.get("updated_at"))


def is_location_current_for_order(location: dict, order_updated_at) -> bool:
    if not order_updated_at or not location.get("updated_at"):
        return False
    try:
        order_time = order_updated_at if isinstance(order_updated_at, datetime) else datetime.fromisoformat(str(order_updated_at).replace("Z", "+00:00"))
        location_time = datetime.fromisoformat(str(location["updated_at"]).replace("Z", "+00:00"))
        if order_time.tzinfo is None:
            order_time = order_time.replace(tzinfo=timezone.utc)
        if location_time.tzinfo is None:
            location_time = location_time.replace(tzinfo=timezone.utc)
        return location_time >= order_time
    except (TypeError, ValueError):
        return False


def get_tracking_location(order_id: str, order_updated_at) -> dict:
    if order_id in active_tracking_data:
        location = active_tracking_data[order_id]
        if is_location_current_for_order(location, order_updated_at):
            return {"status": "success", "data": location}
    try:
        from app.db.supabase_client import get_supabase_client
        result = get_supabase_client().table("live_tracking_locations").select("*").eq("order_id", order_id).limit(1).execute()
        if result.data:
            location = result.data[0]
            if is_location_current_for_order(location, order_updated_at):
                active_tracking_data[order_id] = location
                return {"status": "success", "data": location}
    except Exception as error:
        print(f"Failed to read tracking location for {order_id}: {error}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Live tracking is temporarily unavailable because the location store could not be reached.",
        ) from error
    return {"status": "pending", "message": "Waiting for a fresh GPS update from the assigned rider."}

@router.put("/{order_id}/location")
async def update_rider_location(order_id: str, location: LocationUpdate, rider: dict = Depends(get_current_rider)):
    """
    REST Endpoint: Rider app calls this every 3 seconds to push their phone's GPS.
    """
    try:
        tracking_data = location.normalized()
        tracking_data["updated_at"] = datetime.now(timezone.utc).isoformat()
    except ValueError as error:
        from fastapi import HTTPException
        raise HTTPException(status_code=400, detail=str(error))
    from app.db.database import fetch_order_by_id
    order = fetch_order_by_id(order_id)
    if (
        not order
        or order.get("rider_id") != rider["id"]
        or order.get("status") not in ACTIVE_DELIVERY_STATUSES
    ):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only update locations for your assigned orders.")
    if not persist_tracking_location(order_id, tracking_data):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Rider location could not be saved. Check the Supabase live tracking table and backend credentials.",
        )
    active_tracking_data[order_id] = tracking_data

    # Notify the customer once when the rider reports arrival at the destination.
    if location.status == "arrived" and order_id not in arrival_notifications_sent:
        try:
            from app.db.database import fetch_order_by_id
            order = fetch_order_by_id(order_id)
            customer_id = order.get("customer_id") if order else None
            if customer_id:
                from app.api.v1.endpoints.orders import create_notification
                create_notification(
                    user_id=customer_id,
                    user_type="customer",
                    title="Your rider is here",
                    message="Your rider has arrived at your delivery location.",
                    notification_type="delivery",
                    order_id=order_id,
                )
                arrival_notifications_sent.add(order_id)
        except Exception as error:
            print(f"Failed to create rider arrival notification: {error}")

    return {"status": "success"}
