from typing import Optional, List, Dict, Any, Literal
from pydantic import BaseModel, Field, field_validator
from datetime import datetime
from urllib.parse import urlsplit


class OrderItem(BaseModel):
    product_id: str
    name: str
    quantity: int = Field(..., gt=0)
    price: float = Field(..., ge=0)


class OrderCreate(BaseModel):
    client_order_id: Optional[str] = Field(default=None, max_length=120)
    customer_id: str
    age_confirmed: bool = False
    customer_name: Optional[str] = None
    items: List[OrderItem]
    delivery_address: str
    delivery_notes: Optional[str] = None
    coupon_code: Optional[str] = None
    payment_method: str = "cod"  # cod, online, split
    payment_screenshot: Optional[str] = None  # URL or path to payment screenshot
    customer_phone: Optional[str] = Field(default=None, max_length=20)
    alternative_phone: Optional[str] = Field(default=None, max_length=20)
    delivery_distance_km: Optional[float] = Field(default=0.0, ge=0)
    delivery_latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    delivery_longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    points_to_redeem: int = Field(default=0, ge=0)
    delivery_fee_payment_amount: Optional[float] = Field(default=None, ge=0)
    delivery_fee_payment_method: Optional[str] = None
    delivery_location_url: Optional[str] = None


class PaymentConfirmation(BaseModel):
    cash_amount: float = Field(default=0, ge=0)
    online_amount: float = Field(default=0, ge=0)
    online_provider: Optional[Literal["esewa", "khalti", "fonepay", "rider_qr", "other"]] = None
    tip_amount: float = Field(default=0, ge=0, le=1000000)
    reference: Optional[str] = Field(default=None, max_length=160)
    evidence_url: Optional[str] = Field(default=None, max_length=2000)
    notes: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("evidence_url")
    @classmethod
    def evidence_is_an_http_url(cls, value):
        if value is not None:
            parsed = urlsplit(value)
            if parsed.scheme not in {"http", "https"} or not parsed.netloc:
                raise ValueError("Evidence must be an absolute HTTP or HTTPS URL.")
        return value

class OrderUpdate(BaseModel):
    status: Optional[str] = None
    rider_id: Optional[str] = None
    delivery_notes: Optional[str] = None
    payment_status: Optional[str] = None
    payment_method: Optional[str] = None
    remaining_due: Optional[float] = Field(default=None, ge=0)


class OrderResponse(BaseModel):
    id: str
    order_number: Optional[int] = None
    customer_id: Optional[str] = None
    customer_name: Optional[str] = None
    rider_id: Optional[str] = None
    delivery_rider: Optional[Dict[str, Any]] = None
    status: str
    items: List[OrderItem]
    subtotal: float
    delivery_fee: float
    tax: float
    total: float
    delivery_address: str
    delivery_notes: Optional[str] = None
    payment_status: str = "pending"
    remaining_due: Optional[float] = None
    payment_method: str = "cod"
    coupon_code: Optional[str] = None
    discount_amount: float = 0.0
    payment_screenshot: Optional[str] = None
    delivery_fee_payment_method: Optional[str] = None
    customer_phone: Optional[str] = None
    alternative_phone: Optional[str] = None
    delivery_location_url: Optional[str] = None
    source: str = "website"
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class OrderStatusUpdate(BaseModel):
    status: str = Field(..., pattern=r'^(pending|placed|confirmed|preparing|out_for_delivery|delivered|cancelled)$')
    rider_id: Optional[str] = None


class CustomerAddressCreate(BaseModel):
    customer_id: str
    street: str
    landmark: Optional[str] = None
    city: str
    postal_code: Optional[str] = None
    is_default: bool = False


class CustomerAddressUpdate(BaseModel):
    street: Optional[str] = None
    landmark: Optional[str] = None
    city: Optional[str] = None
    postal_code: Optional[str] = None
    is_default: Optional[bool] = None


class CustomerAddressResponse(BaseModel):
    id: str
    customer_id: str
    street: str
    landmark: Optional[str] = None
    city: str
    postal_code: Optional[str] = None
    is_default: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class DeliveryRatingCreate(BaseModel):
    customer_id: str
    rating: int = Field(..., ge=1, le=5)
    review: Optional[str] = Field(default=None, max_length=1000)
