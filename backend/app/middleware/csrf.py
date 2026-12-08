from urllib.parse import urlsplit

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.responses import JSONResponse


SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


def normalize_origin(value: str, *, allow_path: bool = False) -> str | None:
    try:
        parsed = urlsplit(value.strip())
        if (
            parsed.scheme.lower() not in {"http", "https"}
            or not parsed.hostname
            or parsed.username is not None
            or parsed.password is not None
            or (not allow_path and parsed.path not in {"", "/"})
            or (not allow_path and (parsed.query or parsed.fragment))
        ):
            return None
        port = parsed.port
    except ValueError:
        return None

    scheme = parsed.scheme.lower()
    hostname = parsed.hostname.lower()
    if ":" in hostname:
        hostname = f"[{hostname}]"
    if port is not None and not (scheme == "http" and port == 80) and not (scheme == "https" and port == 443):
        hostname = f"{hostname}:{port}"
    return f"{scheme}://{hostname}"


class CSRFMiddleware(BaseHTTPMiddleware):
    """Reject cross-site browser requests that can change application state."""

    def __init__(self, app, allowed_origins: set[str]):
        super().__init__(app)
        self.allowed_origins = {
            normalized
            for origin in allowed_origins
            if (normalized := normalize_origin(origin)) is not None
        }

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        if request.method.upper() in SAFE_METHODS:
            return await call_next(request)

        if request.headers.get("sec-fetch-site", "").lower() == "cross-site":
            return JSONResponse(status_code=403, content={"detail": "Cross-site request rejected"})

        origin_header = request.headers.get("origin")
        referer_header = request.headers.get("referer")
        if origin_header:
            request_origin = normalize_origin(origin_header)
        elif referer_header:
            request_origin = normalize_origin(referer_header, allow_path=True)
        else:
            # API clients using explicit Bearer tokens do not need ambient cookie auth.
            if "cookie" in request.headers:
                return JSONResponse(status_code=403, content={"detail": "Request origin is required"})
            return await call_next(request)

        if request_origin not in self.allowed_origins:
            return JSONResponse(status_code=403, content={"detail": "Untrusted request origin"})

        return await call_next(request)
