import logging
import time
from typing import Optional, Tuple
from uuid import uuid4
from fastapi import Request, Response, HTTPException, status

from core.config import settings
from core.redis import redis_client

logger = logging.getLogger(__name__)


def get_client_ip(request: Request) -> str:
    """Extract real client IP address, respecting reverse proxy headers."""
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded.split(",")[0].strip()

    real_ip = request.headers.get("X-Real-IP")
    if real_ip:
        return real_ip.strip()

    return request.client.host if request.client else "127.0.0.1"


def check_rate_limit(
    key: str,
    limit: int,
    window: int
) -> Tuple[bool, int, int]:
    """
    Sliding window rate limit algorithm using Redis sorted sets.

    Returns:
        (is_allowed: bool, remaining_requests: int, reset_seconds: int)
    """
    if not settings.RATE_LIMIT_ENABLED:
        return True, limit, window

    now = time.time()
    clear_before = now - window
    member = f"{now}:{uuid4().hex}"

    try:
        pipeline = redis_client.pipeline()
        # Remove elements older than the current sliding window
        pipeline.zremrangebyscore(key, 0, clear_before)
        # Count remaining elements in window
        pipeline.zcard(key)
        # Add current request timestamp with unique member ID
        pipeline.zadd(key, {member: now})
        # Set expiry for the key
        pipeline.expire(key, window + 1)
        results = pipeline.execute()

        current_count = results[1]

        if current_count >= limit:
            # Over limit: remove current timestamp to avoid artificially inflating window
            redis_client.zrem(key, member)

            # Find oldest entry in window to calculate retry-after seconds
            oldest = redis_client.zrange(key, 0, 0, withscores=True)
            if oldest:
                oldest_time = oldest[0][1]
                reset_seconds = max(1, int(oldest_time + window - now))
            else:
                reset_seconds = window

            return False, 0, reset_seconds

        remaining = max(0, limit - current_count - 1)
        reset_seconds = window
        return True, remaining, reset_seconds

    except Exception as exc:
        # Graceful fallback: fail-open if Redis encounters an error
        logger.warning("Rate limiter Redis failure: %s. Allowing request.", exc)
        return True, limit, window


class RateLimiter:
    """
    FastAPI dependency for per-route rate limiting.

    Usage:
        @router.post("/login", dependencies=[Depends(RateLimiter(times=5, seconds=60, scope="login"))])
    """

    def __init__(
        self,
        times: Optional[int] = None,
        seconds: Optional[int] = None,
        scope: str = "default",
    ):
        self.times = times or settings.RATE_LIMIT_DEFAULT_REQUESTS
        self.seconds = seconds or settings.RATE_LIMIT_DEFAULT_WINDOW
        self.scope = scope

    async def __call__(self, request: Request, response: Response):
        if not settings.RATE_LIMIT_ENABLED:
            return

        client_ip = get_client_ip(request)
        key = f"rate_limit:{self.scope}:{client_ip}"

        is_allowed, remaining, reset_seconds = check_rate_limit(
            key, self.times, self.seconds
        )

        # Set rate limit headers
        response.headers["X-RateLimit-Limit"] = str(self.times)
        response.headers["X-RateLimit-Remaining"] = str(remaining)
        response.headers["X-RateLimit-Reset"] = str(reset_seconds)

        if not is_allowed:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Too many requests. Please try again in {reset_seconds} seconds.",
                headers={
                    "Retry-After": str(reset_seconds),
                    "X-RateLimit-Limit": str(self.times),
                    "X-RateLimit-Remaining": "0",
                    "X-RateLimit-Reset": str(reset_seconds),
                }
            )
