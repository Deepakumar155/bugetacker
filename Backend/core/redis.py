
from typing import Dict, Any
import redis

from core.config import settings


# Explicit thread-safe connection pool for Redis
redis_pool = redis.ConnectionPool.from_url(
    settings.REDIS_URL,
    max_connections=settings.REDIS_MAX_CONNECTIONS,
    socket_timeout=settings.REDIS_SOCKET_TIMEOUT,
    socket_connect_timeout=settings.REDIS_SOCKET_CONNECT_TIMEOUT,
    socket_keepalive=True,
    decode_responses=True
)

redis_client = redis.Redis(connection_pool=redis_pool)


def get_redis_pool_status() -> Dict[str, Any]:
    """Retrieve runtime Redis connection pool metrics."""
    in_use = len(getattr(redis_pool, "_in_use_connections", []))
    available = len(getattr(redis_pool, "_available_connections", []))
    return {
        "max_connections": settings.REDIS_MAX_CONNECTIONS,
        "in_use_connections": in_use,
        "available_connections": available,
        "total_allocated_connections": in_use + available,
    }

