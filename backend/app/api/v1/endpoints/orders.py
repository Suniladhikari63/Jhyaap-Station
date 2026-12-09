import uuid
from typing import Optional, List
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException, status as http_status, Request, Depends, Query

from app.db.database import (
    fetch_orders_by_rider,
    fetch_all_orders,
    fetch_order_by_id,
    save_order,
    update_order_status,
    get_connection,
    is_postgres,
    save_delivery_rating,
    fetch_delivery_rating,
    fetch_order_by_idempotency_key,
    fetch_customer_by_id,
    delete_order,
)
from app.models.order import (
    OrderCreate, OrderUpdate, OrderResponse, OrderStatusUpdate, PaymentConfirmation,
    CustomerAddressCreate, CustomerAddressUpdate, CustomerAddressResponse, DeliveryRatingCreate
)
from app.middleware.rate_limiter import limiter, get_rate_limit
from app.middleware.auth import (
    get_current_admin,
    get_current_customer,
    get_optional_customer,
    get_current_rider,
    require_admin_permission,
)
from app.services.admin_audit import record_admin_audit
from app.api.v1.endpoints.coupons import fetch_coupon_by_code
from app.services.delivery_pricing import (
    BASE_DELIVERY_FEE,
    RoutingServiceError,
    calculate_delivery_fee,
    calculate_road_distance_km,
    round_delivery_distance_km,
)

router = APIRouter(prefix="/orders", tags=["orders"])

def create_notification(user_id: str, user_type: str, title: str, message: str, notification_type: str, order_id: str = None, action_link: str = None):
    """Helper function to create a notification using Supabase"""
    from app.db.supabase_client import get_supabase_client
    try:
        supabase = get_supabase_client()
        notification_id = str(uuid.uuid4())
        now = datetime.now().isoformat()
        
        notification_data = {
            "id": notification_id,
            "user_id": user_id,
            "user_type": user_type,
            "type": notification_type,
            "title": title,
            "message": message,
            "data": {"order_id": order_id} if order_id else {},
            "is_read": False,
            "created_at": now
        }
        
        supabase.table("notifications").insert(notification_data).execute()
    except Exception as e:
        print(f"Notification skipped: {e}")


@router.get("", response_model=List[OrderResponse])
@limiter.limit(get_rate_limit("general"))
def get_orders(request: Request, rider_id: Optional[str] = None, status: Optional[str] = None, admin: dict = Depends(require_admin_permission("orders:read"))):
    """
    Get all orders, optionally filtered by rider_id and status.
    If rider_id is provided, returns only that rider's orders.
    Rate limited to 100 requests per minute.
    """
    try:
        if rider_id:
            orders = fetch_orders_by_rider(rider_id, status=status)
        else:
            # Admin view: all orders (would need authentication middleware)
            orders = fetch_all_orders(status=status)
            from app.db.database import fetch_customer_by_id
            for order in orders:
                customer = fetch_customer_by_id(order.get("customer_id"))
                if customer:
                    order["customer_name"] = customer.get("name") or customer.get("full_name")
                    order["customer_phone"] = order.get("customer_phone") or customer.get("phone_number")
                if order.get("rider_id"):
                    from app.db.database import fetch_rider_by_id
                    rider = fetch_rider_by_id(order["rider_id"])
                    if rider:
                        order["delivery_rider"] = {
                            "id": rider.get("id"),
                            "name": rider.get("name"),
                            "phone_number": rider.get("phone_number"),
                            "vehicle_type": rider.get("vehicle_type"),
                        }
        return orders
    except Exception as e:
        raise HTTPException(
            status_code=http_status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch orders: {str(e)}"
        )


@router.get("/{order_id}", response_model=OrderResponse)
@limiter.limit(get_rate_limit("general"))
def get_order(request: Request, order_id: str, admin: dict = Depends(require_admin_permission("orders:read"))):
    """Get a specific order by ID. Rate limited to 100 requests per minute."""
    order = fetch_order_by_id(order_id)
    if not order:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail=f"Order with ID '{order_id}' not found."
        )
    return order


@router.get("/rider/{rider_id}", response_model=List[OrderResponse])
@limiter.limit(get_rate_limit("general"))
def get_rider_orders(request: Request, rider_id: str, status: Optional[str] = None, rider: dict = Depends(get_current_rider)):
    """Get all orders for a specific rider, optionally filtered by status. Rate limited to 100 requests per minute."""
    if rider["id"] != rider_id:
        raise HTTPException(status_code=http_status.HTTP_403_FORBIDDEN, detail="You can only view your own orders.")
    try:
        orders = fetch_orders_by_rider(rider_id, status=status)
        return orders
    except Exception as e:
        raise HTTPException(
            status_code=http_status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch rider orders: {str(e)}"
        )


@router.get("/rider/{rider_id}/order/{order_id}", response_model=OrderResponse)
@limiter.limit(get_rate_limit("general"))
def get_assigned_rider_order(
    request: Request,
    rider_id: str,
    order_id: str,
    rider: dict = Depends(get_current_rider),
):
    """Return order details only to the rider currently assigned to that order."""
    if rider["id"] != rider_id:
        raise HTTPException(
            status_code=http_status.HTTP_403_FORBIDDEN,
            detail="You can only view your own assignments.",
        )

    order = fetch_order_by_id(order_id)
    if not order or order.get("rider_id") != rider_id:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail="Order not found or not assigned to you.",
        )

    customer = fetch_customer_by_id(order.get("customer_id"))
    order["customer_name"] = (customer or {}).get("name") or "Customer"
    order["customer_phone"] = order.get("customer_phone") or (customer or {}).get("phone_number")
    order["delivery_rider"] = {
        "id": rider["id"],
        "name": rider.get("name"),
        "phone_number": rider.get("phone_number"),
        "vehicle_type": rider.get("vehicle_type"),
    }
    return order


@router.post("", response_model=OrderResponse, dependencies=[Depends(require_admin_permission("orders:write"))])
@limiter.limit(get_rate_limit("general"))
def create_order(request: Request, payload: OrderCreate):
    """Create a new order. Rate limited to 100 requests per minute."""
    # Generate order ID if not provided
    order_data = payload.model_dump()
    order_data["id"] = str(uuid.uuid4())
    
    # Convert items to dict format for database
    items_list = [item.model_dump() for item in payload.items]
    order_data["items"] = items_list
    
    try:
        saved_order = save_order(order_data)

        return saved_order
    except Exception as e:
        raise HTTPException(
            status_code=http_status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create order: {str(e)}"
        )


@router.delete("/{order_id}", dependencies=[Depends(require_admin_permission("orders:write"))])
@limiter.limit(get_rate_limit("admin"))
def delete_order_endpoint(
    request: Request,
    order_id: str,
    admin: dict = Depends(get_current_admin),
):
    """Permanently delete an order and its directly related order records."""
    order = fetch_order_by_id(order_id)
    if not order:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail=f"Order with ID '{order_id}' not found.",
        )
    try:
        deleted = delete_order(order_id)
    except Exception as exc:
        raise HTTPException(
            status_code=http_status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to delete order: {str(exc)}",
        )
    if not deleted:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail=f"Order with ID '{order_id}' not found.",
        )
    record_admin_audit(admin, "deleted", "order", order_id, {
        "order_number": order.get("order_number"),
        "status": order.get("status"),
    })
    return {"message": "Order deleted successfully", "success": True, "order_id": order_id}


@router.put("/{order_id}", response_model=OrderResponse)
@limiter.limit(get_rate_limit("general"))
def update_order(request: Request, order_id: str, payload: OrderUpdate, admin: dict = Depends(require_admin_permission("orders:write"))):
    """Update an existing order (status, rider_id, notes). Rate limited to 100 requests per minute."""
    order = fetch_order_by_id(order_id)
    if not order:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail=f"Order with ID '{order_id}' not found."
        )
    if payload.payment_status is not None or payload.remaining_due is not None or payload.payment_method is not None:
        require_admin_permission("payments:write")(admin)
    previous_payment_status = order.get("payment_status")
    
    # Update fields if provided
    if payload.status is not None:
        success = update_order_status(order_id, payload.status)
        if not success:
            raise HTTPException(
                status_code=http_status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to update order status."
            )
        order["status"] = payload.status
    
    if "rider_id" in payload.model_fields_set:
        order["rider_id"] = payload.rider_id
    
    if payload.delivery_notes is not None:
        order["delivery_notes"] = payload.delivery_notes

    if payload.payment_status is not None:
        valid_payment_statuses = {
            "pending",
            "delivery_fee_verification_pending",
            "under_review",
            "paid",
        }
        if payload.payment_status not in valid_payment_statuses:
            raise HTTPException(
                status_code=http_status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid payment status. Must be one of: {', '.join(sorted(valid_payment_statuses))}",
            )
        if payload.payment_status == "paid":
            raise HTTPException(
                status_code=http_status.HTTP_409_CONFLICT,
                detail="Payment status can only become paid through the payment verification workflow.",
            )
        order["payment_status"] = payload.payment_status

    if payload.remaining_due is not None:
        if payload.remaining_due > float(order.get("total") or 0):
            raise HTTPException(
                status_code=http_status.HTTP_400_BAD_REQUEST,
                detail="Remaining due cannot exceed the order total.",
            )
        order["remaining_due"] = payload.remaining_due

    if any(value is not None for value in (payload.delivery_notes, payload.payment_status, payload.remaining_due)) or "rider_id" in payload.model_fields_set:
        payment_record = None
        is_first_proof_verification = (
            payload.payment_status == "under_review"
            and previous_payment_status in {"pending", "delivery_fee_verification_pending"}
            and bool(order.get("payment_screenshot"))
        )
        if is_first_proof_verification:
            proof_amount = max(0, float(order.get("total") or 0) - float(order.get("remaining_due") or 0))
            if proof_amount <= 0:
                proof_amount = min(
                    float(order.get("total") or 0),
                    float(order.get("delivery_fee") or 0)
                    if order.get("payment_method") == "cod"
                    else float(order.get("total") or 0),
                )
            if proof_amount > 0:
                payment_record = {
                    "id": str(uuid.uuid4()),
                    "idempotency_key": f"proof:{order_id}",
                    "order_id": order_id,
                    "customer_id": order.get("customer_id"),
                    "amount": proof_amount,
                    "method": (
                        order.get("delivery_fee_payment_method") or "online"
                        if order.get("payment_method") == "cod"
                        else order.get("payment_method") or "online"
                    ),
                    "status": "reported",
                    "paid_at": None,
                    "cash_amount": 0,
                    "online_amount": proof_amount,
                    "rider_id": None,
                    "evidence_url": order.get("payment_screenshot"),
                    "notes": "Customer payment evidence submitted for review",
                }
        save_order(order, payment_record=payment_record)

    changed_fields = {
        key: value
        for key, value in {
            "status": payload.status,
            "rider_id": payload.rider_id,
            "payment_status": payload.payment_status,
            "remaining_due": payload.remaining_due,
        }.items()
        if value is not None or (key == "rider_id" and key in payload.model_fields_set)
    }
    if changed_fields:
        record_admin_audit(admin, "updated", "order", order_id, changed_fields)
    
    return order


@router.patch("/{order_id}/status")
@limiter.limit(get_rate_limit("general"))
def update_order_status_endpoint(request: Request, order_id: str, status: str, admin: dict = Depends(require_admin_permission("orders:write"))):
    """
    Update only the status of an order. Rate limited to 100 requests per minute.
    This is the primary endpoint used by riders to advance order status.
    """
    valid_statuses = ["pending", "confirmed", "accepted", "preparing", "out_for_delivery", "picked_up", "delivered", "cancelled"]
    if status not in valid_statuses:
        raise HTTPException(
            status_code=http_status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid status. Must be one of: {', '.join(valid_statuses)}"
        )
    
    order = fetch_order_by_id(order_id)
    if not order:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail=f"Order with ID '{order_id}' not found."
        )
    
    # Send SMS notification to customer for specific status changes
    previous_status = order.get("status")
    if status in ["preparing", "out_for_delivery", "picked_up", "delivered"]:
        try:
            from app.db.database import get_connection, is_postgres
            from app.services.sms_service import send_order_notification_sms
            
            conn = get_connection()
            cursor = conn.cursor()
            
            # Fetch customer phone number and delivery area
            if is_postgres(conn):
                cursor.execute(
                    "SELECT phone_number, delivery_address FROM customers WHERE id = %s",
                    (order.get("customer_id"),)
                )
            else:
                cursor.execute(
                    "SELECT phone_number, delivery_address FROM customers WHERE id = ?",
                    (order.get("customer_id"),)
                )
            
            row = cursor.fetchone()
            if row:
                if isinstance(row, dict):
                    phone_number = row.get("phone_number")
                    delivery_address = row.get("delivery_address")
                else:
                    phone_number = row[0] if row else None
                    delivery_address = row[1] if len(row) > 1 else None
                
                # Get ETA based on delivery area
                eta_minutes = None
                if delivery_address and status in ["out_for_delivery", "picked_up"]:
                    # Extract area from delivery address (last part usually contains area name)
                    address_parts = delivery_address.split(',')
                    if address_parts:
                        area_name = address_parts[-1].strip()
                        # Simple ETA estimation based on common areas
                        # In production, this should come from delivery areas database
                        eta_map = {
                            "Thamel": 35, "New Baneshwor": 35, "Putalisadak": 35, "Durbarmarg": 35,
                            "New Road": 35, "Kamaladi": 35, "Asan": 35, "Maitighar": 35,
                            "Lazimpat": 45, "Baluwatar": 45, "Maharajgunj": 45, "Naxal": 45,
                            "Sinamangal": 45, "Chabahil": 45, "Gaushala": 45, "Gongabu": 45,
                            "Samakhusi": 45, "Balaju": 45, "Swayambhu": 45, "Boudha": 45,
                            "Koteshwor": 60, "Jorpati": 60, "Kapan": 60, "Budhanilkantha": 60,
                            "Kalanki": 60, "Kalimati": 60, "Teku": 60, "Tripureshwor": 60,
                            "Shankhamul": 60, "Kirtipur": 75, "Panga": 75, "Nayabazar": 75,
                            "Satdobato": 60, "Tikathali": 60, "Pulchowk": 55, "Jawalakhel": 55,
                            "Kupondole": 55, "Sanepa": 55, "Ekantakuna": 55, "Lagankhel": 55,
                            "Kumaripati": 55, "Imadol": 65, "Lubhu": 65, "Godawari": 90,
                            "Bungamati": 85, "Harisiddhi": 85, "Thaiba": 90, "Patan": 70,
                            "Dhobighat": 75, "Nakhipot": 75, "Chapagaun": 75, "Balkhu": 75,
                            "Satungal": 75, "Kuleshwor": 75, "Thapathali": 70, "Machhegaun": 75,
                            "Bhaktapur": 90, "Madhyapur Thimi": 85, "Suryabinayak": 95,
                            "Jagati": 90, "Kausaltar": 85, "Balkot": 90, "Sallaghari": 95,
                            "Changunarayan": 100, "Sirutar": 95, "Bode": 90, "Siddhapur": 90,
                            "Tatopati": 90, "Byasi": 90, "Gatthaghar": 90, "Kamalbinayak": 90,
                            "Nagarikot": 90
                        }
                        # Try to match area name (case insensitive)
                        for area, eta in eta_map.items():
                            if area.lower() in area_name.lower():
                                eta_minutes = eta
                                break
                        # Default ETA if no match
                        if eta_minutes is None:
                            eta_minutes = 45
                
                if phone_number:
                    # Send SMS notification with ETA
                    import asyncio
                    asyncio.create_task(send_order_notification_sms(phone_number, order_id, status, eta_minutes))
            
            cursor.close()
            conn.close()
        except Exception as e:
            print(f"Failed to send SMS notification: {e}")
    
    # When admin changes status to "out_for_delivery", auto-assign an available rider
    if status == "out_for_delivery" and not order.get("rider_id"):
        from app.db.database import fetch_available_riders
        available_riders = fetch_available_riders()
        if available_riders:
            # Assign the first available rider
            rider_id = available_riders[0]["id"]
            order["rider_id"] = rider_id
            order["status"] = "out_for_delivery"
            order["updated_at"] = datetime.now().isoformat()
            save_order(order)
            
            # Send notification to customer about rider assignment
            from app.db.database import fetch_all_riders
            riders = fetch_all_riders()
            rider = next((r for r in riders if r["id"] == rider_id), None)
            if rider:
                create_notification(
                    user_id=order["customer_id"],
                    user_type="customer",
                    title="Rider Assigned",
                    message=f"Your order has been assigned to rider {rider['name']}. Waiting for rider acceptance.",
                    notification_type="order_status",
                    order_id=order_id
                )
            
            record_admin_audit(admin, "status_changed", "order", order_id, {
                "from": previous_status,
                "to": status,
                "rider_id": rider_id,
            })
            return {"message": f"Order status updated to 'out_for_delivery' and assigned to rider {rider_id}. Waiting for rider acceptance.", "success": True, "rider_id": rider_id}
        else:
            raise HTTPException(
                status_code=http_status.HTTP_400_BAD_REQUEST,
                detail="No available riders to assign for delivery"
            )
    
    success = update_order_status(order_id, status)
    if not success:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail=f"Order with ID '{order_id}' not found."
        )
    record_admin_audit(admin, "status_changed", "order", order_id, {
        "from": previous_status,
        "to": status,
    })
    return {"message": f"Order status updated to '{status}'", "success": True}


@router.post("/rider/{rider_id}/pickup/{order_id}")
@limiter.limit(get_rate_limit("general"))
def rider_pickup_order(request: Request, rider_id: str, order_id: str, rider: dict = Depends(get_current_rider)):
    """
    Rider confirms they have picked up the order from the store.
    This enables live GPS tracking for the delivery.
    Only the assigned rider can pick up the order.
    Rate limited to 100 requests per minute.
    """
    if rider["id"] != rider_id:
        raise HTTPException(status_code=http_status.HTTP_403_FORBIDDEN, detail="You can only act on your own assignments.")
    order = fetch_order_by_id(order_id)
    if not order:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail=f"Order with ID '{order_id}' not found."
        )
    
    # Check if order is assigned to this rider
    if order.get("rider_id") != rider_id:
        raise HTTPException(
            status_code=http_status.HTTP_403_FORBIDDEN,
            detail="This order is not assigned to you."
        )
    
    # Check if order is in correct state for pickup
    if order["status"] == "picked_up":
        return {"message": "Order pickup was already confirmed.", "success": True}
    if order["status"] not in ("accepted", "out_for_delivery"):
        raise HTTPException(
            status_code=http_status.HTTP_400_BAD_REQUEST,
            detail=f"Order with status '{order['status']}' cannot be picked up."
        )
    
    # Update order status to picked_up
    success = update_order_status(order_id, "picked_up")
    if not success:
        raise HTTPException(
            status_code=http_status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to update order status"
        )
    
    # Send notification to customer that rider picked up order
    from app.db.database import fetch_all_riders
    riders = fetch_all_riders()
    rider = next((r for r in riders if r["id"] == rider_id), None)
    if rider:
        create_notification(
            user_id=order["customer_id"],
            user_type="customer",
            title="Order Picked Up",
            message=f"Rider {rider['name']} has picked up your order. Live tracking started!",
            notification_type="order_status",
            order_id=order_id
        )
        
        # Also send notification to admin that rider started delivery
        create_notification(
            user_id="admin",
            user_type="admin",
            title="Rider Started Delivery",
            message=f"Rider {rider['name']} has picked up order #{order.get('order_number', order_id)}. Live tracking active.",
            notification_type="delivery_started",
            order_id=order_id
        )
    
    return {"message": "Order picked up successfully. Delivery tracking started.", "success": True}


# Customer-specific endpoints
def calculate_coupon_discount(code: str, subtotal: float, delivery_fee: float):
    coupon = fetch_coupon_by_code(code.upper())
    if not coupon or not coupon.get("is_active"):
        raise HTTPException(status_code=http_status.HTTP_400_BAD_REQUEST, detail="Invalid or inactive coupon code.")

    def parse_datetime(value):
        parsed = value if isinstance(value, datetime) else datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed

    now = datetime.now(timezone.utc)
    if now < parse_datetime(coupon["valid_from"]) or now > parse_datetime(coupon["valid_until"]):
        raise HTTPException(status_code=http_status.HTTP_400_BAD_REQUEST, detail="Coupon is expired or not yet valid.")
    if coupon.get("usage_limit") and coupon.get("usage_count", 0) >= coupon["usage_limit"]:
        raise HTTPException(status_code=http_status.HTTP_400_BAD_REQUEST, detail="Coupon usage limit reached.")
    if subtotal < float(coupon.get("minimum_order_amount") or 0):
        raise HTTPException(status_code=http_status.HTTP_400_BAD_REQUEST, detail="Minimum order amount for this coupon has not been met.")

    value = float(coupon.get("value") or 0)
    coupon_type = coupon.get("coupon_type")
    if coupon_type == "percentage":
        discount = subtotal * (value / 100)
    elif coupon_type == "fixed_amount":
        discount = value
    elif coupon_type == "free_delivery":
        discount = delivery_fee
    else:
        raise HTTPException(status_code=http_status.HTTP_400_BAD_REQUEST, detail="Unsupported coupon type.")
    maximum = coupon.get("max_discount_amount")
    if maximum is not None:
        discount = min(discount, float(maximum))
    return min(max(discount, 0), subtotal + delivery_fee), coupon

@router.post("/customer/create", response_model=OrderResponse)
@limiter.limit(get_rate_limit("general"))
def create_customer_order(request: Request, payload: OrderCreate, customer: dict = Depends(get_current_customer)):
    """
    Create a new order for a customer with automatic calculations.
    Automatically calculates subtotal, tax, and total based on items.
    Creates notification for admin about new order.
    Rate limited to 100 requests per minute.
    """
    if payload.customer_id != customer["customer_id"]:
        raise HTTPException(status_code=http_status.HTTP_403_FORBIDDEN, detail="You can only place orders for your account.")
    if not payload.age_confirmed:
        raise HTTPException(
            status_code=http_status.HTTP_403_FORBIDDEN,
            detail="Confirm that you are at least 18 years old before placing an order.",
        )
    idempotency_key = payload.client_order_id or str(uuid.uuid4())
    existing_order = fetch_order_by_idempotency_key(idempotency_key, customer["customer_id"])
    if existing_order:
        return existing_order
    if not payload.items:
        raise HTTPException(status_code=http_status.HTTP_400_BAD_REQUEST, detail="An order must contain at least one item.")
    from app.db.database import fetch_product_by_id
    requested_quantities = {}
    for item in payload.items:
        requested_quantities[item.product_id] = requested_quantities.get(item.product_id, 0) + int(item.quantity)

    authoritative_items = []
    subtotal = 0.0
    for product_id, quantity in requested_quantities.items():
        product = fetch_product_by_id(product_id)
        if not product or not product.get("inStock", True):
            raise HTTPException(status_code=http_status.HTTP_400_BAD_REQUEST, detail=f"Product {product_id} is unavailable.")
        if product.get("stockQuantity") is None:
            raise HTTPException(
                status_code=http_status.HTTP_409_CONFLICT,
                detail=f"Stock count is not initialized for {product.get('name', product_id)}. Add stock in Inventory before accepting orders.",
            )
        unit_price = float(product["price"])
        if quantity > int(product["stockQuantity"]):
            raise HTTPException(status_code=http_status.HTTP_409_CONFLICT, detail=f"Insufficient stock for {product.get('name', product_id)}. Available: {product['stockQuantity']}; requested: {quantity}.")
        subtotal += unit_price * quantity
        authoritative_items.append({
            "product_id": product_id,
            "name": product["name"],
            "quantity": quantity,
            "price": unit_price,
        })

    if payload.delivery_latitude is None or payload.delivery_longitude is None:
        raise HTTPException(status_code=http_status.HTTP_400_BAD_REQUEST, detail="A map location is required to calculate delivery distance.")
    try:
        delivery_distance_km = round_delivery_distance_km(
            calculate_road_distance_km(payload.delivery_latitude, payload.delivery_longitude)
        )
    except RoutingServiceError as error:
        raise HTTPException(status_code=http_status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(error)) from error
    delivery_fee = calculate_delivery_fee(delivery_distance_km)
    tax = 0.0

    if payload.payment_method not in {"cod", "esewa", "khalti", "fonepay"}:
        raise HTTPException(status_code=http_status.HTTP_400_BAD_REQUEST, detail="Unsupported payment method.")
    if not payload.payment_screenshot:
        raise HTTPException(status_code=http_status.HTTP_400_BAD_REQUEST, detail="A payment screenshot is required for verification.")
    if payload.payment_method == "cod":
        if payload.delivery_fee_payment_method not in {"esewa", "khalti", "fonepay"}:
            raise HTTPException(status_code=http_status.HTTP_400_BAD_REQUEST, detail="Select an eSewa, Khalti, or Fonepay QR to pay the delivery fee.")
        if payload.delivery_fee_payment_amount is None or abs(payload.delivery_fee_payment_amount - delivery_fee) > 0.01:
            raise HTTPException(status_code=http_status.HTTP_400_BAD_REQUEST, detail="Upfront delivery-fee payment must equal the calculated delivery fee.")
    
    # Calculate total
    total = subtotal + delivery_fee + tax
    
    # Validate and calculate the coupon on the server. Never trust a discount
    # amount calculated only in the browser.
    points_to_redeem = int(payload.points_to_redeem)
    if points_to_redeem:
        raise HTTPException(status_code=http_status.HTTP_400_BAD_REQUEST, detail="Loyalty points can be redeemed for rewards items, not as a checkout discount.")
    coupon_discount = 0.0
    coupon = None
    if payload.coupon_code:
        coupon_discount, coupon = calculate_coupon_discount(payload.coupon_code, subtotal, delivery_fee)
    
    discount_amount = min(coupon_discount, subtotal + delivery_fee)
    total = max(0, subtotal + delivery_fee + tax - discount_amount)
    
    # Generate order data
    order_data = {
        "id": str(uuid.uuid4()),
        "idempotency_key": idempotency_key,
        "customer_id": customer["customer_id"],
        "rider_id": None,
        "status": "pending",
        "items": authoritative_items,
        "subtotal": subtotal,
        "delivery_fee": delivery_fee,
        "tax": tax,
        "total": total,
        "remaining_due": total,
        "delivery_address": payload.delivery_address,
        "delivery_notes": payload.delivery_notes,
        "payment_status": "delivery_fee_verification_pending" if payload.payment_method == "cod" else "pending",
        "payment_method": payload.payment_method,
        "delivery_fee_payment_method": payload.delivery_fee_payment_method,
        "coupon_code": payload.coupon_code.strip().upper() if payload.coupon_code else None,
        "discount_amount": discount_amount,
        "points_redeemed": points_to_redeem,
        "payment_screenshot": payload.payment_screenshot,
        "customer_phone": payload.customer_phone,
        "alternative_phone": payload.alternative_phone,
        "delivery_location_url": payload.delivery_location_url,
        "created_at": datetime.now().isoformat(),
        "updated_at": datetime.now().isoformat()
    }
    
    try:
        saved_order = save_order(order_data)
        
        # Create notification for admin about new order
        from app.db.database import fetch_customer_by_id
        customer_record = fetch_customer_by_id(payload.customer_id)
        customer_name = customer_record.get("name", "Unknown") if customer_record else "Unknown"
        customer_phone = saved_order.get("customer_phone") or (
            customer_record.get("phone_number", "N/A") if customer_record else "N/A"
        )
        saved_order["customer_name"] = customer_name
        saved_order["customer_phone"] = customer_phone

        try:
            from app.services.email_service import send_order_notification
            send_order_notification(saved_order, customer_record.get("email") if customer_record else None)
        except Exception as email_error:
            print(f"Order email dispatch failed: {email_error}")
        
        # Format items for notification
        items_summary = ", ".join([f"{item['name']} x{item['quantity']}" for item in saved_order.get("items", [])[:3]])
        if len(saved_order.get("items", [])) > 3:
            items_summary += f" +{len(saved_order['items']) - 3} more"
        
        # Format order time
        order_time = datetime.fromisoformat(saved_order["created_at"]).strftime("%H:%M")
        
        create_notification(
            user_id="admin",
            user_type="admin",
            title="New Order Received",
            message=f"Order No {saved_order.get('order_number', 'N/A')} - Rs {saved_order['total']} | {customer_name} | {customer_phone} | Alt: {saved_order.get('alternative_phone') or 'N/A'} | {items_summary} | {order_time}",
            notification_type="order_created",
            order_id=saved_order["id"]
        )
        
        saved_order["total"] = total
        saved_order["discount_amount"] = discount_amount
        return saved_order
    except ValueError as e:
        existing_order = fetch_order_by_idempotency_key(idempotency_key, customer["customer_id"])
        if existing_order:
            return existing_order
        detail = str(e).strip()
        if not detail:
            print(f"Customer order creation conflict without detail: {e!r}")
            detail = "Stock or checkout data changed while placing the order. Refresh checkout and try again."
        raise HTTPException(status_code=http_status.HTTP_409_CONFLICT, detail=detail)
    except Exception as e:
        existing_order = fetch_order_by_idempotency_key(idempotency_key, customer["customer_id"])
        if existing_order:
            return existing_order
        print(f"Customer order creation failed: {e}")
        raise HTTPException(
            status_code=http_status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create order. Please retry."
        )


@router.get("/customer/{customer_id}", response_model=List[OrderResponse])
@limiter.limit(get_rate_limit("general"))
def get_customer_orders(request: Request, customer_id: str, status: Optional[str] = None, customer: dict = Depends(get_current_customer)):
    """
    Get all orders for a specific customer, optionally filtered by status.
    Rate limited to 100 requests per minute.
    """
    if customer["customer_id"] != customer_id:
        raise HTTPException(status_code=http_status.HTTP_403_FORBIDDEN, detail="You can only view your own orders.")
    conn = get_connection()
    cursor = conn.cursor()
    
    try:
        if is_postgres(conn):
            if status:
                cursor.execute(
                    "SELECT * FROM orders WHERE customer_id = %s AND status = %s ORDER BY created_at DESC",
                    (customer_id, status)
                )
            else:
                cursor.execute(
                    "SELECT * FROM orders WHERE customer_id = %s ORDER BY created_at DESC",
                    (customer_id,)
                )
        else:
            if status:
                cursor.execute(
                    "SELECT * FROM orders WHERE customer_id = ? AND status = ? ORDER BY created_at DESC",
                    (customer_id, status)
                )
            else:
                cursor.execute(
                    "SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC",
                    (customer_id,)
                )
        
        rows = cursor.fetchall()
        orders = []
        from app.db.database import _deserialize_order_items
        for row in rows:
            if isinstance(row, dict):
                order = dict(row)
            else:
                columns = [col[0] for col in cursor.description]
                order = dict(zip(columns, row))
            order["items"] = _deserialize_order_items(order.get("items"))
            orders.append(order)
        
        return orders
    except Exception as e:
        raise HTTPException(
            status_code=http_status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch customer orders: {str(e)}"
        )
    finally:
        cursor.close()
        conn.close()


@router.delete("/{order_id}/cancel")
@limiter.limit(get_rate_limit("general"))
def cancel_order(request: Request, order_id: str, customer: dict = Depends(get_current_customer)):
    """
    Cancel an order. Only allowed if order is in 'pending' or 'accepted' status.
    Rate limited to 100 requests per minute.
    """
    order = fetch_order_by_id(order_id)
    if not order:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail=f"Order with ID '{order_id}' not found."
        )
    if order.get("customer_id") != customer["customer_id"]:
        raise HTTPException(status_code=http_status.HTTP_403_FORBIDDEN, detail="You can only cancel your own orders.")
    
    # Check if order can be cancelled
    if order["status"] not in ["pending", "placed"]:
        raise HTTPException(
            status_code=http_status.HTTP_400_BAD_REQUEST,
            detail=f"Order with status '{order['status']}' cannot be cancelled."
        )

    # Update order status to cancelled
    success = update_order_status(order_id, "cancelled")
    if not success:
        raise HTTPException(
            status_code=http_status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to cancel order."
        )
    
    return {"message": "Order cancelled successfully", "success": True}


# Customer address management endpoints
@router.post("/customer/address", response_model=CustomerAddressResponse)
@limiter.limit(get_rate_limit("general"))
def create_customer_address(request: Request, payload: CustomerAddressCreate, customer: dict = Depends(get_current_customer)):
    """
    Create a new address for a customer.
    If is_default is true, removes default status from other addresses.
    Rate limited to 100 requests per minute.
    """
    if payload.customer_id != customer["customer_id"]:
        raise HTTPException(status_code=http_status.HTTP_403_FORBIDDEN, detail="You can only manage your own addresses.")
    conn = get_connection()
    cursor = conn.cursor()
    
    try:
        # If setting as default, remove default from other addresses
        if payload.is_default:
            if is_postgres(conn):
                cursor.execute(
                    "UPDATE customer_addresses SET is_default = false WHERE customer_id = %s",
                    (payload.customer_id,)
                )
            else:
                cursor.execute(
                    "UPDATE customer_addresses SET is_default = 0 WHERE customer_id = ?",
                    (payload.customer_id,)
                )
        
        # Create new address
        address_data = {
            "id": str(uuid.uuid4()),
            "customer_id": customer["customer_id"],
            "street": payload.street,
            "landmark": payload.landmark,
            "city": payload.city,
            "postal_code": payload.postal_code,
            "is_default": payload.is_default,
            "created_at": datetime.now().isoformat(),
            "updated_at": datetime.now().isoformat()
        }
        
        if is_postgres(conn):
            cursor.execute("""
                INSERT INTO customer_addresses 
                (id, customer_id, street, landmark, city, postal_code, is_default, created_at, updated_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            """, (
                address_data["id"],
                address_data["customer_id"],
                address_data["street"],
                address_data["landmark"],
                address_data["city"],
                address_data["postal_code"],
                address_data["is_default"],
                address_data["created_at"],
                address_data["updated_at"]
            ))
        else:
            cursor.execute("""
                INSERT INTO customer_addresses 
                (id, customer_id, street, landmark, city, postal_code, is_default, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                address_data["id"],
                address_data["customer_id"],
                address_data["street"],
                address_data["landmark"],
                address_data["city"],
                address_data["postal_code"],
                address_data["is_default"],
                address_data["created_at"],
                address_data["updated_at"]
            ))
        
        conn.commit()
        return address_data
    except Exception as e:
        conn.rollback()
        raise HTTPException(
            status_code=http_status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create address: {str(e)}"
        )
    finally:
        cursor.close()
        conn.close()


@router.get("/customer/{customer_id}/addresses", response_model=List[CustomerAddressResponse])
@limiter.limit(get_rate_limit("general"))
def get_customer_addresses(request: Request, customer_id: str, customer: dict = Depends(get_current_customer)):
    """
    Get all addresses for a specific customer.
    Rate limited to 100 requests per minute.
    """
    if customer_id != customer["customer_id"]:
        raise HTTPException(status_code=http_status.HTTP_403_FORBIDDEN, detail="You can only view your own addresses.")
    conn = get_connection()
    cursor = conn.cursor()
    
    try:
        if is_postgres(conn):
            cursor.execute(
                "SELECT * FROM customer_addresses WHERE customer_id = %s ORDER BY is_default DESC, created_at DESC",
                (customer_id,)
            )
        else:
            cursor.execute(
                "SELECT * FROM customer_addresses WHERE customer_id = ? ORDER BY is_default DESC, created_at DESC",
                (customer_id,)
            )
        
        rows = cursor.fetchall()
        addresses = []
        for row in rows:
            if isinstance(row, dict):
                addresses.append(dict(row))
            else:
                columns = [col[0] for col in cursor.description]
                addresses.append(dict(zip(columns, row)))
        
        return addresses
    except Exception as e:
        raise HTTPException(
            status_code=http_status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch addresses: {str(e)}"
        )
    finally:
        cursor.close()
        conn.close()


@router.put("/customer/address/{address_id}", response_model=CustomerAddressResponse)
@limiter.limit(get_rate_limit("general"))
def update_customer_address(request: Request, address_id: str, payload: CustomerAddressUpdate, customer: dict = Depends(get_current_customer)):
    """
    Update an existing customer address.
    Rate limited to 100 requests per minute.
    """
    conn = get_connection()
    cursor = conn.cursor()
    
    try:
        # Get existing address
        if is_postgres(conn):
            cursor.execute("SELECT * FROM customer_addresses WHERE id = %s", (address_id,))
        else:
            cursor.execute("SELECT * FROM customer_addresses WHERE id = ?", (address_id,))
        
        row = cursor.fetchone()
        if not row:
            raise HTTPException(
                status_code=http_status.HTTP_404_NOT_FOUND,
                detail=f"Address with ID '{address_id}' not found."
            )
        
        if isinstance(row, dict):
            address = dict(row)
        else:
            columns = [col[0] for col in cursor.description]
            address = dict(zip(columns, row))
        if address.get("customer_id") != customer["customer_id"]:
            raise HTTPException(status_code=http_status.HTTP_403_FORBIDDEN, detail="You can only update your own addresses.")
        
        # Update fields if provided
        if payload.street is not None:
            address["street"] = payload.street
        if payload.landmark is not None:
            address["landmark"] = payload.landmark
        if payload.city is not None:
            address["city"] = payload.city
        if payload.postal_code is not None:
            address["postal_code"] = payload.postal_code
        if payload.is_default is not None:
            # If setting as default, remove default from other addresses
            if payload.is_default:
                if is_postgres(conn):
                    cursor.execute(
                        "UPDATE customer_addresses SET is_default = false WHERE customer_id = %s AND id != %s",
                        (address["customer_id"], address_id)
                    )
                else:
                    cursor.execute(
                        "UPDATE customer_addresses SET is_default = 0 WHERE customer_id = ? AND id != ?",
                        (address["customer_id"], address_id)
                    )
            address["is_default"] = payload.is_default
        
        address["updated_at"] = datetime.now().isoformat()
        
        # Update address
        if is_postgres(conn):
            cursor.execute("""
                UPDATE customer_addresses 
                SET street = %s, landmark = %s, city = %s, postal_code = %s, is_default = %s, updated_at = %s
                WHERE id = %s
            """, (
                address["street"],
                address["landmark"],
                address["city"],
                address["postal_code"],
                address["is_default"],
                address["updated_at"],
                address_id
            ))
        else:
            cursor.execute("""
                UPDATE customer_addresses 
                SET street = ?, landmark = ?, city = ?, postal_code = ?, is_default = ?, updated_at = ?
                WHERE id = ?
            """, (
                address["street"],
                address["landmark"],
                address["city"],
                address["postal_code"],
                address["is_default"],
                address["updated_at"],
                address_id
            ))
        
        conn.commit()
        return address
    except HTTPException:
        raise
    except Exception as e:
        conn.rollback()
        raise HTTPException(
            status_code=http_status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to update address: {str(e)}"
        )
    finally:
        cursor.close()
        conn.close()


@router.delete("/customer/address/{address_id}")
@limiter.limit(get_rate_limit("general"))
def delete_customer_address(request: Request, address_id: str, customer: dict = Depends(get_current_customer)):
    """
    Delete a customer address.
    Rate limited to 100 requests per minute.
    """
    conn = get_connection()
    cursor = conn.cursor()
    
    try:
        placeholder = "%s" if is_postgres(conn) else "?"
        cursor.execute(
            f"DELETE FROM customer_addresses WHERE id = {placeholder} AND customer_id = {placeholder}",
            (address_id, customer["customer_id"]),
        )
        
        conn.commit()
        
        if cursor.rowcount == 0:
            raise HTTPException(
                status_code=http_status.HTTP_404_NOT_FOUND,
                detail=f"Address with ID '{address_id}' not found."
            )
        
        return {"message": "Address deleted successfully", "success": True}
    except HTTPException:
        raise
    except Exception as e:
        conn.rollback()
        raise HTTPException(
            status_code=http_status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to delete address: {str(e)}"
        )
    finally:
        cursor.close()
        conn.close()


# Rider-specific order action endpoints
@router.post("/rider/{rider_id}/deliver/{order_id}")
@limiter.limit(get_rate_limit("general"))
def rider_deliver_order(request: Request, rider_id: str, order_id: str, payload: PaymentConfirmation = PaymentConfirmation(), rider: dict = Depends(get_current_rider)):
    """
    Rider marks order as delivered. Only allowed after pickup by the assigned rider.
    Rate limited to 100 requests per minute.
    """
    if rider["id"] != rider_id:
        raise HTTPException(status_code=http_status.HTTP_403_FORBIDDEN, detail="You can only act on your own assignments.")
    order = fetch_order_by_id(order_id)
    if not order:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail=f"Order with ID '{order_id}' not found."
        )
    
    # Check if order is assigned to this rider
    if order.get("rider_id") != rider_id:
        raise HTTPException(
            status_code=http_status.HTTP_403_FORBIDDEN,
            detail="Order not assigned to this rider."
        )
    
    # Accept legacy out_for_delivery records as well as the explicit pickup state.
    if order["status"] != "picked_up":
        raise HTTPException(
            status_code=http_status.HTTP_400_BAD_REQUEST,
            detail=f"Order with status '{order['status']}' cannot be marked as delivered."
        )
    paid_amount = float(payload.cash_amount or 0) + float(payload.online_amount or 0)
    remaining_due = float(order.get("remaining_due") if order.get("remaining_due") is not None else order.get("total") or 0)
    if paid_amount > 0 and str(order.get("payment_method") or "cod").lower() != "cod":
        raise HTTPException(
            status_code=http_status.HTTP_400_BAD_REQUEST,
            detail="Rider collection can only be recorded for a cash-on-delivery order.",
        )
    if paid_amount > remaining_due + 0.01:
        raise HTTPException(status_code=http_status.HTTP_400_BAD_REQUEST, detail="Recorded payment cannot exceed the remaining due.")

    # Update order status to delivered
    order["status"] = "delivered"
    order["remaining_due"] = max(0, remaining_due - paid_amount)
    if paid_amount > 0:
        order["payment_status"] = "under_review"
    order["updated_at"] = datetime.now().isoformat()
    
    try:
        cash_amount = float(payload.cash_amount or 0)
        online_amount = float(payload.online_amount or 0)
        payment_method = "split" if cash_amount > 0 and online_amount > 0 else ("cod" if cash_amount > 0 else "online")
        payment_record = {
            "id": str(uuid.uuid4()),
            "idempotency_key": f"delivery:{order_id}",
            "order_id": order_id,
            "customer_id": order.get("customer_id"),
            "amount": paid_amount,
            "method": payment_method,
            "status": "reported" if paid_amount > 0 else "pending",
            "paid_at": None,
            "cash_amount": cash_amount,
            "online_amount": online_amount,
            "online_provider": payload.online_provider if online_amount > 0 else None,
            "rider_id": rider_id,
            "reference": payload.reference,
            "evidence_url": payload.evidence_url,
            "notes": payload.notes,
            "tip_amount": float(payload.tip_amount or 0),
        }
        save_order(order, payment_record=payment_record)
        
        # Log delivery earnings for rider
        from app.db.database import save_earning
        earning_data = {
            "id": str(uuid.uuid4()),
            "rider_id": rider_id,
            "order_id": order_id,
            "delivery_fee": order.get("delivery_fee", BASE_DELIVERY_FEE),
            "earned_at": datetime.now().isoformat()
        }
        save_earning(earning_data)
        
        # Create notification for customer
        create_notification(
            user_id=order["customer_id"],
            user_type="customer",
            title="Order Delivered",
            message="Your order has been successfully delivered. Thank you for your order!",
            notification_type="delivery",
            order_id=order_id
        )
        
        return {"message": "Order marked as delivered successfully", "success": True}
    except Exception as e:
        raise HTTPException(
            status_code=http_status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to deliver order: {str(e)}"
        )


@router.get("/rider/{rider_id}/available")
@limiter.limit(get_rate_limit("general"))
def get_available_orders_for_rider(request: Request, rider_id: str, rider: dict = Depends(get_current_rider)):
    """
    Get all available orders (pending orders without rider assignment).
    Rate limited to 100 requests per minute.
    """
    if rider["id"] != rider_id:
        raise HTTPException(status_code=http_status.HTTP_403_FORBIDDEN, detail="You can only view orders for your account.")
    conn = get_connection()
    cursor = conn.cursor()
    
    try:
        if is_postgres(conn):
            cursor.execute(
                "SELECT * FROM orders WHERE status = 'pending' AND rider_id IS NULL ORDER BY created_at DESC"
            )
        else:
            cursor.execute(
                "SELECT * FROM orders WHERE status = 'pending' AND rider_id IS NULL ORDER BY created_at DESC"
            )
        
        rows = cursor.fetchall()
        orders = []
        for row in rows:
            if isinstance(row, dict):
                orders.append(dict(row))
            else:
                columns = [col[0] for col in cursor.description]
                orders.append(dict(zip(columns, row)))
        
        return orders
    except Exception as e:
        raise HTTPException(
            status_code=http_status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch available orders: {str(e)}"
        )
    finally:
        cursor.close()
        conn.close()


# Order tracking system
@router.get("/tracking/by-number/{order_number}")
@limiter.limit(get_rate_limit("general"))
def get_order_tracking_by_number(
    request: Request,
    order_number: int,
    access_token: Optional[str] = Query(default=None, max_length=2048),
    customer: Optional[dict] = Depends(get_optional_customer),
):
    """Track and view order details using customer auth or a signed email link."""
    from app.db.database import fetch_order_by_number
    from app.services.order_access import has_order_email_access

    order = fetch_order_by_number(order_number)
    if not order:
        raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Order number not found.")
    customer_is_owner = customer and order.get("customer_id") == customer["customer_id"]
    email_link_is_valid = has_order_email_access(access_token, order)
    if not customer_is_owner and not email_link_is_valid:
        raise HTTPException(status_code=http_status.HTTP_403_FORBIDDEN, detail="You can only track your own orders.")

    rider_info = None
    if order.get("rider_id"):
        from app.db.database import fetch_rider_by_id
        rider = fetch_rider_by_id(order["rider_id"])
        if rider:
            rider_info = {
                "id": rider.get("id"),
                "name": rider.get("name"),
                "phone_number": rider.get("phone_number"),
                "vehicle_type": rider.get("vehicle_type"),
            }

    return {
        "order_id": order["id"],
        "order_number": order.get("order_number"),
        "current_status": order["status"],
        "status_message": {
            "pending": "Waiting for rider assignment",
            "accepted": "Order accepted, preparing for pickup",
            "preparing": "Order is being prepared",
            "picked_up": "Rider has picked up the order",
            "out_for_delivery": "Order is out for delivery",
            "delivered": "Order delivered",
            "cancelled": "Order cancelled",
        }.get(order["status"], "Unknown status"),
        "rider": rider_info,
        "delivery_address": order.get("delivery_address"),
        "created_at": order.get("created_at"),
        "updated_at": order.get("updated_at"),
        "items": order.get("items") or [],
        "subtotal": float(order.get("subtotal") or 0),
        "discount_amount": float(order.get("discount_amount") or 0),
        "delivery_fee": float(order.get("delivery_fee") or 0),
        "tax": float(order.get("tax") or 0),
        "total": float(order.get("total") or 0),
        "payment_method": order.get("payment_method"),
        "payment_status": order.get("payment_status"),
        "customer_name": order.get("customer_name"),
        "customer_phone": order.get("customer_phone"),
        "alternative_phone": order.get("alternative_phone"),
        "delivery_location_url": order.get("delivery_location_url"),
    }


@router.get("/{order_id}/tracking")
@limiter.limit(get_rate_limit("general"))
def get_order_tracking(request: Request, order_id: str, customer: dict = Depends(get_current_customer)):
    """
    Get real-time tracking information for an order including current status, rider info, and ETA.
    Rate limited to 100 requests per minute.
    """
    order = fetch_order_by_id(order_id)
    if not order:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail=f"Order with ID '{order_id}' not found."
        )
    if order.get("customer_id") != customer["customer_id"]:
        raise HTTPException(status_code=http_status.HTTP_403_FORBIDDEN, detail="You can only track your own orders.")
    
    # Report the workflow state without inventing a time estimate.
    status_eta = {
        "pending": "Waiting for rider assignment",
        "accepted": "Order accepted, preparing for pickup",
        "preparing": "Order is being prepared",
        "out_for_delivery": "Order is out for delivery",
        "picked_up": "Rider has picked up the order",
        "delivered": "Order delivered",
        "cancelled": "Order cancelled"
    }
    
    # Get rider information if assigned
    rider_info = None
    if order.get("rider_id"):
        from app.db.database import fetch_rider_by_id
        rider = fetch_rider_by_id(order["rider_id"])
        if rider:
            rider_info = {
                "id": rider.get("id"),
                "name": rider.get("name"),
                "phone_number": rider.get("phone_number"),
                "vehicle_type": rider.get("vehicle_type")
            }
    
    tracking_data = {
        "order_id": order_id,
        "current_status": order["status"],
        "status_message": status_eta.get(order["status"], "Unknown status"),
        "rider": rider_info,
        "delivery_address": order.get("delivery_address"),
        "created_at": order.get("created_at"),
        "updated_at": order.get("updated_at"),
    }

    return tracking_data


@router.get("/{order_id}/history")
@limiter.limit(get_rate_limit("general"))
def get_order_status_history(request: Request, order_id: str, customer: dict = Depends(get_current_customer)):
    """
    Get the status history of an order.
    Note: This is a simplified version. For full history, you'd need a separate order_status_history table.
    Rate limited to 100 requests per minute.
    """
    order = fetch_order_by_id(order_id)
    if not order:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail=f"Order with ID '{order_id}' not found."
        )
    if order.get("customer_id") != customer["customer_id"]:
        raise HTTPException(status_code=http_status.HTTP_403_FORBIDDEN, detail="You can only view your own order history.")
    
    conn = get_connection()
    cursor = conn.cursor()
    try:
        placeholder = "%s" if is_postgres(conn) else "?"
        cursor.execute(
            f"SELECT status, changed_at FROM order_status_history WHERE order_id = {placeholder} ORDER BY changed_at",
            (order_id,),
        )
        rows = cursor.fetchall()
        status_history = [
            {
                "status": row["status"] if isinstance(row, dict) else row[0],
                "timestamp": row["changed_at"] if isinstance(row, dict) else row[1],
                "message": f"Order {row['status'] if isinstance(row, dict) else row[0]}",
            }
            for row in rows
        ]
    finally:
        cursor.close()
        conn.close()
    if not status_history:
        status_history = [{"status": order["status"], "timestamp": order.get("updated_at"), "message": "Current order status"}]
    
    return {
        "order_id": order_id,
        "status_history": status_history
    }

@router.get("/{order_id}/rating")
@limiter.limit(get_rate_limit("general"))
def get_delivery_rating(request: Request, order_id: str, customer: dict = Depends(get_current_customer)):
    order = fetch_order_by_id(order_id)
    if not order or order.get("customer_id") != customer["customer_id"]:
        raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Order not found.")
    rating = fetch_delivery_rating(order_id)
    return rating or {"order_id": order_id, "rating": None, "review": None}


@router.post("/{order_id}/notify-arrival")
@limiter.limit(get_rate_limit("general"))
def notify_customer_arrival(request: Request, order_id: str, payload: dict = None, rider: dict = Depends(get_current_rider)):
    """
    Rider notifies customer that they are arriving at the destination.
    This is called when rider reaches 'near_destination' status.
    Rate limited to 100 requests per minute.
    """
    order = fetch_order_by_id(order_id)
    if not order:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail=f"Order with ID '{order_id}' not found."
        )
    if order.get("rider_id") != rider["id"]:
        raise HTTPException(status_code=http_status.HTTP_403_FORBIDDEN, detail="You can only notify customers for your assigned orders.")
    
    # Get rider name from payload or fetch from riders table
    rider_name = "Rider"
    if payload and payload.get("rider_name"):
        rider_name = payload["rider_name"]
    elif order.get("rider_id"):
        from app.db.database import fetch_all_riders
        riders = fetch_all_riders()
        rider = next((r for r in riders if r["id"] == order["rider_id"]), None)
        if rider:
            rider_name = rider["name"]
    
    # Create notification for customer
    create_notification(
        user_id=order["customer_id"],
        user_type="customer",
        title="Rider Arriving!",
        message=f"Your rider {rider_name} is arriving at your location. Please be ready to receive your order.",
        notification_type="rider_arrival",
        order_id=order_id
    )
    
    # Mark arrival notification as sent in order
    conn = get_connection()
    cursor = conn.cursor()
    try:
        if is_postgres(conn):
            cursor.execute(
                "UPDATE orders SET arrival_notification_sent = true, updated_at = %s WHERE id = %s",
                (datetime.now().isoformat(), order_id)
            )
        else:
            cursor.execute(
                "UPDATE orders SET arrival_notification_sent = 1, updated_at = ? WHERE id = ?",
                (datetime.now().isoformat(), order_id)
            )
        conn.commit()
    except Exception as e:
        # Column might not exist yet, that's okay
        print(f"Warning: Could not mark arrival notification as sent: {e}")
    finally:
        cursor.close()
        conn.close()
    
    return {"message": "Customer notified of rider arrival", "success": True}


@router.get("/{order_id}/notifications")
@limiter.limit(get_rate_limit("general"))
def get_order_notifications(request: Request, order_id: str, customer: dict = Depends(get_current_customer)):
    """
    Get notifications for a specific order, including arrival notifications.
    Rate limited to 100 requests per minute.
    """
    order = fetch_order_by_id(order_id)
    if not order:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail=f"Order with ID '{order_id}' not found."
        )
    if order.get("customer_id") != customer["customer_id"]:
        raise HTTPException(status_code=http_status.HTTP_403_FORBIDDEN, detail="You can only view notifications for your orders.")
    
    # Check if arrival notification has been sent
    has_arrival_notification = False
    rider_name = None
    
    conn = get_connection()
    cursor = conn.cursor()
    try:
        if is_postgres(conn):
            cursor.execute(
                "SELECT arrival_notification_sent, rider_id FROM orders WHERE id = %s",
                (order_id,)
            )
        else:
            cursor.execute(
                "SELECT arrival_notification_sent, rider_id FROM orders WHERE id = ?",
                (order_id,)
            )
        
        row = cursor.fetchone()
        if row:
            if isinstance(row, dict):
                has_arrival_notification = row.get("arrival_notification_sent", False)
                rider_id = row.get("rider_id")
            else:
                has_arrival_notification = row[0] if row else False
                rider_id = row[1] if len(row) > 1 else None
            
            # Get rider name if arrival notification was sent
            if has_arrival_notification and rider_id:
                from app.db.database import fetch_all_riders
                riders = fetch_all_riders()
                rider = next((r for r in riders if r["id"] == rider_id), None)
                if rider:
                    rider_name = rider["name"]
    except Exception as e:
        # Column might not exist yet, check notifications table instead
        print(f"Warning: Could not check arrival_notification_sent column: {e}")
        
        # Fallback: check notifications table
        from app.db.supabase_client import get_supabase_client
        supabase = get_supabase_client()
        try:
            result = supabase.table("notifications").select("*").eq("order_id", order_id).eq("type", "rider_arrival").eq("is_read", False).execute()
            if result.data:
                has_arrival_notification = True
                if result.data[0].get("data", {}).get("rider_name"):
                    rider_name = result.data[0]["data"]["rider_name"]
        except Exception as e2:
            print(f"Could not check notifications table: {e2}")
    finally:
        cursor.close()
        conn.close()
    
    return {
        "order_id": order_id,
        "hasArrivalNotification": has_arrival_notification,
        "rider_name": rider_name
    }


@router.post("/{order_id}/rating")
@limiter.limit(get_rate_limit("general"))
def create_delivery_rating(request: Request, order_id: str, payload: DeliveryRatingCreate, customer: dict = Depends(get_current_customer)):
    order = fetch_order_by_id(order_id)
    if not order:
        raise HTTPException(status_code=http_status.HTTP_404_NOT_FOUND, detail="Order not found.")
    if customer["customer_id"] != payload.customer_id or order.get("customer_id") != customer["customer_id"]:
        raise HTTPException(status_code=http_status.HTTP_403_FORBIDDEN, detail="This order does not belong to the customer.")
    if order.get("status") != "delivered":
        raise HTTPException(status_code=http_status.HTTP_400_BAD_REQUEST, detail="Ratings are available after delivery.")

    saved = save_delivery_rating({
        "order_id": order_id,
        "customer_id": payload.customer_id,
        "rider_id": order.get("rider_id"),
        "rating": payload.rating,
        "review": payload.review,
        "created_at": datetime.now().isoformat(),
    })
    return saved
