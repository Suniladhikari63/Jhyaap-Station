import json
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field

from app.db.database import get_connection, is_postgres
from app.middleware.auth import require_admin_permission
from app.middleware.rate_limiter import get_rate_limit, limiter

router = APIRouter(prefix="/page-builder", tags=["page-builder"])
LEGACY_CONFIG_PATH = Path(__file__).resolve().parents[4] / "data" / "page_builder.json"
CONFIG_KEY = "page_builder"

DEFAULT_SECTIONS = [
    {
        "id": "hero-main",
        "type": "hero",
        "label": "Hero Banner Slider",
        "visible": True,
        "settings": {
            "minHeight": 420,
            "slides": [
                {
                    "id": "slide-1",
                    "title": "Midnight Liquors Delivered in 30 Mins",
                    "subtitle": "Chilled whiskey, craft vodka, mixers & ice delivered straight to your door across Kathmandu Valley.",
                    "image": "https://images.unsplash.com/photo-1527061011665-3652c757a4d4?auto=format&fit=crop&w=1600&q=80",
                    "cta": "Explore Flash Deals",
                    "link": "category=whiskey",
                    "tag": "⚡ 30-MIN EXPRESS"
                },
                {
                    "id": "slide-2",
                    "title": "Exclusive Party Combo Packs",
                    "subtitle": "Get free mixers, ice & chaser snacks bundled with premium bottles.",
                    "image": "https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?auto=format&fit=crop&w=1600&q=80",
                    "cta": "View Combo Packs",
                    "link": "category=combo",
                    "tag": "🔥 BEST VALUE"
                }
            ]
        }
    },
    {
        "id": "categories-bar",
        "type": "categories",
        "label": "Category Navigator",
        "visible": True,
        "settings": {
            "title": "Shop by Category",
            "columns": 6,
            "style": "pills"
        }
    },
    {
        "id": "announcement-card",
        "type": "custom-html",
        "label": "Announcement Card",
        "visible": True,
        "settings": {
            "title": "Special Announcement",
            "subtitle": "Share an update or promotion with your customers."
        }
    },
    {
        "id": "flash-deals",
        "type": "flash-deals",
        "label": "Flash Deals & Countdown",
        "visible": True,
        "settings": {
            "title": "Flash Deals",
            "timerEnd": "04:00 AM",
            "columns": 4
        }
    },
    {
        "id": "price-drop",
        "type": "price-drop",
        "label": "Tonight's Price Drop",
        "visible": True,
        "settings": {
            "title": "Tonight's Price Drop",
            "subtitle": "Special prices for a limited time",
            "limit": 8
        }
    },
    {
        "id": "trending",
        "type": "product-carousel",
        "label": "Trending Products",
        "visible": True,
        "settings": {
            "title": "Trending Products",
            "subtitle": "What everyone is ordering tonight",
            "source": "trending",
            "columns": 4,
            "limit": 8
        }
    },
    {
        "id": "promo-banner",
        "type": "promo-banner",
        "label": "Cards Carousel",
        "visible": True,
        "settings": {
            "banner1": {
                "title": "Weekend Liquidation",
                "subtitle": "Up to 25% OFF on Single Malt Whiskeys",
                "tag": "LIMITED TIME",
                "image": "https://images.unsplash.com/photo-1569529465841-dfecdab7503b?auto=format&fit=crop&w=800&q=80",
                "cta": "Shop Whiskeys",
                "link": "category=whiskey"
            },
            "banner2": {
                "title": "Cold Craft Beers",
                "subtitle": "Buy 5 get 1 free ice tub on all imported lagers",
                "tag": "CHILLED",
                "image": "https://images.unsplash.com/photo-1608270586620-248524c67de9?auto=format&fit=crop&w=800&q=80",
                "cta": "Shop Beers",
                "link": "category=beer"
            }
        }
    },
    {
        "id": "combo-packs",
        "type": "combo-packs",
        "label": "Combo Packs",
        "visible": True,
        "settings": {
            "title": "Party Combo Packs",
            "subtitle": "Free mixers included"
        }
    },
    {
        "id": "new-arrivals",
        "type": "product-carousel",
        "label": "New Arrivals",
        "visible": True,
        "settings": {
            "title": "New Arrivals",
            "subtitle": "Fresh stock just landed in inventory",
            "source": "new-arrivals",
            "columns": 4,
            "limit": 8
        }
    },
    {
        "id": "reviews-faq",
        "type": "reviews-faq",
        "label": "Reviews & FAQs",
        "visible": True,
        "settings": {
            "reviewsTitle": "Customer Reviews",
            "faqTitle": "Common Questions",
            "faqs": [
                {"q": "How do I place an order?", "a": "Add products to your cart and follow the checkout steps."},
                {"q": "Do you deliver after dark?", "a": "Delivery availability depends on your area and current hours."},
                {"q": "Why do I need to confirm I am 18?", "a": "We verify age at delivery as required by law."}
            ]
        }
    }
]


def default_config() -> dict[str, Any]:
    sections_by_id = {section["id"]: section for section in DEFAULT_SECTIONS}
    section_order = [
        "hero-main",
        "flash-deals",
        "price-drop",
        "promo-banner",
        "announcement-card",
        "categories-bar",
        "trending",
        "combo-packs",
        "new-arrivals",
        "reviews-faq",
    ]
    return {
        "version": 1,
        "theme": {
            "accent": "#F4B63F",
            "radius": 24,
            "contentWidth": 1248,
            "announcement": "🚚 Free Delivery on orders over Rs. 3,000 | Open 9 PM - 4 AM"
        },
        "header": {
            "hours": "10:00 PM – 4:00 AM (NST)",
            "serviceArea": "Kathmandu Valley",
            "ageNotice": "18+ · Valid ID required",
        },
        "catalog": {
            "title": "All bottles",
            "description": "Browse our complete collection and find your next favorite.",
        },
        "cart": {
            "title": "Your Cart",
            "emptyTitle": "Your Bag is Empty",
            "emptyMessage": "Items you add to your bag will appear here. Start exploring our premium collection.",
            "browseButtonText": "Explore Collection",
            "checkoutButtonText": "Proceed to Checkout",
            "assuranceText": "Secure checkout",
            "showSteps": True,
            "showAssurance": True,
        },
        "checkout": {
            "title": "Secure, simple checkout",
            "description": "From cart to delivery — simple, secure, and rewarding.",
            "emptyMessage": "Your cart is empty.",
            "placeOrderText": "Place order",
            "paymentNotice": "Payment is verified by the store before processing.",
            "showProgress": True,
        },
        "sections": [sections_by_id[section_id] for section_id in section_order],
    }


def read_legacy_config() -> dict[str, Any]:
    if not LEGACY_CONFIG_PATH.exists():
        return default_config()
    try:
        config = json.loads(LEGACY_CONFIG_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Stored homepage configuration is invalid.") from error
    if not isinstance(config, dict) or not isinstance(config.get("sections"), list):
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Stored homepage configuration is invalid.")
    return config


class PageBuilderPayload(BaseModel):
    config: dict[str, Any] = Field(default_factory=default_config)


@router.get("")
@limiter.limit(get_rate_limit("general"))
def get_page_builder(request: Request):
    conn = get_connection()
    cursor = conn.cursor()
    try:
        placeholder = "%s" if is_postgres(conn) else "?"
        cursor.execute(f"SELECT payload FROM app_configs WHERE config_key = {placeholder}", (CONFIG_KEY,))
        row = cursor.fetchone()
        if not row:
            return read_legacy_config()
        raw = row["payload"] if isinstance(row, dict) else row[0]
        config = json.loads(raw)
        if not isinstance(config, dict) or not isinstance(config.get("sections"), list):
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Stored homepage configuration is invalid.")
        return config
    except json.JSONDecodeError as error:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Stored homepage configuration is invalid.") from error
    finally:
        cursor.close()
        conn.close()


@router.put("", dependencies=[Depends(require_admin_permission("marketing:write"))])
@limiter.limit(get_rate_limit("admin"))
def save_page_builder(request: Request, payload: PageBuilderPayload):
    config = payload.config
    if not isinstance(config.get("sections"), list):
        raise HTTPException(status_code=422, detail="sections must be a list")
    serialized = json.dumps(config, separators=(",", ":"))
    if len(serialized) > 1_000_000:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="Homepage configuration is too large.")
    conn = get_connection()
    cursor = conn.cursor()
    try:
        if is_postgres(conn):
            cursor.execute(
                """INSERT INTO app_configs (config_key, payload, updated_at)
                   VALUES (%s, %s, CURRENT_TIMESTAMP)
                   ON CONFLICT (config_key) DO UPDATE
                   SET payload = EXCLUDED.payload, updated_at = CURRENT_TIMESTAMP""",
                (CONFIG_KEY, serialized),
            )
        else:
            cursor.execute(
                "INSERT OR REPLACE INTO app_configs (config_key, payload, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)",
                (CONFIG_KEY, serialized),
            )
        conn.commit()
        return config
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()
        conn.close()
