import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.v1.router import api_router
from app.core.config import settings
from app.db.database import init_db
from app.middleware.rate_limiter import limiter, custom_rate_limit_handler
from app.middleware.security_headers import SecurityHeadersMiddleware
from app.middleware.https_redirect import HTTPSRedirectMiddleware
from app.middleware.csrf import CSRFMiddleware, normalize_origin
from slowapi.errors import RateLimitExceeded

app = FastAPI(title=settings.APP_NAME)

# Add rate limiting error handler
app.add_exception_handler(RateLimitExceeded, custom_rate_limit_handler)

# Apply rate limiting to the entire app
app.state.limiter = limiter

# Add security headers middleware (always active, production-specific features enabled in prod)
app.add_middleware(
    SecurityHeadersMiddleware,
    include_hsts=settings.APP_ENV == "production",
    include_csp=settings.APP_ENV == "production",
    environment=settings.APP_ENV
)

# Add HTTPS redirect middleware (only in production)
if settings.APP_ENV == "production":
    app.add_middleware(HTTPSRedirectMiddleware, environment=settings.APP_ENV)

# Ensure uploads directory exists and mount it
os.makedirs("uploads", exist_ok=True)
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")

@app.on_event("startup")
def on_startup():
    from app.services.settings_service import get_dynamic_settings
    get_dynamic_settings()
    init_db()


# Local development origins. Staging and production must use explicit configured origins.
dev_origins = [
    "http://localhost:3000",
    "http://localhost:3001",
    "http://localhost:3002",
    "http://localhost:3003",
    "http://localhost:3004",
    "http://localhost:3005",
    "http://localhost:5173",
    "http://localhost:5174",
    "http://localhost:5175",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3001",
    "http://127.0.0.1:3002",
    "http://127.0.0.1:3003",
    "http://127.0.0.1:3004",
    "http://127.0.0.1:3005",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174",
    "http://127.0.0.1:5175",
    "http://192.168.1.5:3000",
    "http://192.168.1.5:3001",
    "http://192.168.1.5:3002",
    "http://192.168.1.5:3003",
    "http://192.168.1.5:3004",
    "http://192.168.1.5:3005",
    "http://192.168.1.5:5173",
    "http://192.168.1.5:5174",
    "http://192.168.1.5:5175",
]

configured_origins = []
if settings.APP_ENV == "development":
    configured_origins.extend(dev_origins)
configured_origins.extend(settings.FRONTEND_ORIGIN.split(","))
configured_origins.extend(settings.ALLOWED_ORIGINS.split(","))

allowed_origins = []
for configured_origin in configured_origins:
    configured_origin = configured_origin.strip()
    if not configured_origin:
        continue
    normalized_origin = normalize_origin(configured_origin)
    if normalized_origin is None:
        raise ValueError(f"Invalid configured browser origin: {configured_origin}")
    if normalized_origin not in allowed_origins:
        allowed_origins.append(normalized_origin)

if settings.APP_ENV in {"staging", "production"} and not allowed_origins:
    raise ValueError("Set FRONTEND_ORIGIN or ALLOWED_ORIGINS to trusted frontend origins")

app.add_middleware(CSRFMiddleware, allowed_origins=set(allowed_origins))

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Accept", "Authorization", "Content-Type", "X-Requested-With", "X-Session-ID", "X-User-Role"],
)

app.include_router(api_router, prefix="/api/v1")


@app.get("/health")
async def health_check():
    return {"status": "ok", "env": settings.APP_ENV, "otp_mode": settings.OTP_MODE}
