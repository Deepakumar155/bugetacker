import logging
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from core.config import settings
from core.rate_limiter import get_client_ip, check_rate_limit

logger = logging.getLogger(__name__)

# Endpoints exempted from global rate limiting
EXEMPT_PATHS = {
    "/",
    "/health",
    "/docs",
    "/redoc",
    "/openapi.json",
}


class RateLimitMiddleware(BaseHTTPMiddleware):
    """
    Global baseline rate limiter middleware across all incoming requests.
    Per-route stricter rate limits can be layered with the RateLimiter dependency.
    """

    async def dispatch(self, request: Request, call_next) -> Response:
        if not settings.RATE_LIMIT_ENABLED or request.method == "OPTIONS" or request.url.path in EXEMPT_PATHS:
            return await call_next(request)

        client_ip = get_client_ip(request)
        key = f"rate_limit:global:{client_ip}"

        limit = settings.RATE_LIMIT_DEFAULT_REQUESTS
        window = settings.RATE_LIMIT_DEFAULT_WINDOW

        is_allowed, remaining, reset_seconds = check_rate_limit(key, limit, window)

        if not is_allowed:
            return JSONResponse(
                status_code=429,
                content={
                    "detail": f"Rate limit exceeded. Try again in {reset_seconds} seconds."
                },
                headers={
                    "Retry-After": str(reset_seconds),
                    "X-RateLimit-Limit": str(limit),
                    "X-RateLimit-Remaining": "0",
                    "X-RateLimit-Reset": str(reset_seconds),
                }
            )

        response: Response = await call_next(request)

        # Append global rate limit headers only if not set by a route-specific RateLimiter
        if "X-RateLimit-Limit" not in response.headers:
            response.headers["X-RateLimit-Limit"] = str(limit)
            response.headers["X-RateLimit-Remaining"] = str(remaining)
            response.headers["X-RateLimit-Reset"] = str(reset_seconds)

        return response
