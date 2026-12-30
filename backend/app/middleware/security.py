import time
from collections import defaultdict, deque

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.core.config import get_settings

MUTATING_METHODS = {"POST", "PUT", "PATCH", "DELETE"}

# Stricter per-route rate limit caps (requests per minute per client IP)
STRICT_WRITE_PREFIXES = (
    "/api/v1/skills/suggest",
    "/api/v1/connections/request",
    "/api/v1/sessions",
)


def _extract_client_ip(request: Request) -> str:
    """Resolve real client IP behind reverse proxies (e.g., Render / Cloudflare)."""
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        first_hop = forwarded.split(",")[0].strip()
        if first_hop:
            return first_hop[:64]
    real_ip = request.headers.get("x-real-ip", "").strip()
    if real_ip:
        return real_ip[:64]
    return request.client.host if request.client else "unknown"


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Attach defensive HTTP security headers to all API responses."""

    async def dispatch(self, request: Request, call_next) -> Response:
        response = await call_next(request)
        settings = get_settings()
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        response.headers.setdefault("Cross-Origin-Opener-Policy", "same-origin")
        response.headers.setdefault("X-Permitted-Cross-Domain-Policies", "none")
        if settings.is_production:
            response.headers.setdefault(
                "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
            )
        return response


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Proxy-aware sliding-window rate limiter with bounded memory and rate-limit headers."""

    def __init__(self, app, window_seconds: int = 60, max_buckets: int = 500) -> None:
        super().__init__(app)
        self.window_seconds = window_seconds
        self.max_buckets = max_buckets
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._last_prune: float = 0.0

    def _prune(self, now: float) -> None:
        if len(self._hits) < self.max_buckets and (now - self._last_prune) < self.window_seconds:
            return
        cutoff = now - self.window_seconds
        stale_keys = [
            key for key, dq in self._hits.items() if not dq or dq[-1] <= cutoff
        ]
        for key in stale_keys:
            self._hits.pop(key, None)
        self._last_prune = now

    def _resolve_rule(self, method: str, path: str, default_limit: int) -> tuple[str, int] | None:
        if not path.startswith("/api/v1"):
            return None

        # Public unauthenticated portfolio endpoint (anti-scraping limit)
        if method == "GET" and path.startswith("/api/v1/profiles/") and path.endswith("/portfolio"):
            return ("public_portfolio", min(60, default_limit))

        if method not in MUTATING_METHODS:
            return None

        # Sandboxed code execution (strictest cap)
        if method == "POST" and path == "/api/v1/code/run":
            return ("code_run", min(15, default_limit))

        # Stricter cap for abuse-sensitive creation/suggestion endpoints
        if any(path == p or path.startswith(f"{p}/") for p in STRICT_WRITE_PREFIXES):
            return ("strict_write", min(30, default_limit))

        return ("write", default_limit)

    async def dispatch(self, request: Request, call_next) -> Response:
        settings = get_settings()
        if not settings.RATE_LIMIT_ENABLED or settings.ENVIRONMENT.lower() == "test":
            return await call_next(request)

        rule = self._resolve_rule(request.method, request.url.path, settings.RATE_LIMIT_PER_MINUTE)
        if rule is None:
            return await call_next(request)

        scope, limit = rule
        client_ip = _extract_client_ip(request)
        bucket_key = f"{scope}:{client_ip}"
        now = time.monotonic()
        cutoff = now - self.window_seconds

        self._prune(now)

        bucket = self._hits[bucket_key]
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()

        if len(bucket) >= limit:
            retry_after = max(1, int(self.window_seconds - (now - bucket[0])))
            return JSONResponse(
                status_code=429,
                headers={
                    "Retry-After": str(retry_after),
                    "X-RateLimit-Limit": str(limit),
                    "X-RateLimit-Remaining": "0",
                },
                content={
                    "success": False,
                    "error": {
                        "code": "RATE_LIMIT_EXCEEDED",
                        "message": f"Too many requests. Please try again in {retry_after}s.",
                    },
                },
            )

        bucket.append(now)
        remaining = max(0, limit - len(bucket))
        response = await call_next(request)
        response.headers.setdefault("X-RateLimit-Limit", str(limit))
        response.headers.setdefault("X-RateLimit-Remaining", str(remaining))
        return response
