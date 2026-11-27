import json
import logging
from typing import Any, Callable, Optional, TypeVar
from core.config import settings
from core.redis import redis_client

logger = logging.getLogger(__name__)

T = TypeVar("T")


def cache_get_json(key: str) -> Optional[Any]:
    """Fetch and deserialize a JSON value from Redis. Returns None on miss or error."""
    try:
        raw = redis_client.get(key)
        if raw is None:
            return None
        return json.loads(raw)
    except Exception as exc:
        logger.warning("Redis cache get failed for key %s: %s", key, exc)
        return None


def cache_set_json(key: str, value: Any, ttl_seconds: int = 60) -> bool:
    """Serialize a value to JSON and store it in Redis with TTL. Fail-safe on error."""
    try:
        payload = json.dumps(value, default=str)
        redis_client.setex(key, max(1, int(ttl_seconds)), payload)
        return True
    except Exception as exc:
        logger.warning("Redis cache set failed for key %s: %s", key, exc)
        return False


def cache_delete(key: str) -> bool:
    """Delete a single cache key from Redis."""
    try:
        redis_client.delete(key)
        return True
    except Exception as exc:
        logger.warning("Redis cache delete failed for key %s: %s", key, exc)
        return False


def cache_invalidate_prefix(prefix: str) -> int:
    """
    Scan and delete all keys matching `prefix*` using non-blocking SCAN + UNLINK/DEL.
    Returns number of keys removed (0 on failure).
    """
    pattern = f"{prefix}*"
    removed = 0
    try:
        batch: list[str] = []
        for k in redis_client.scan_iter(match=pattern, count=200):
            batch.append(k)
            if len(batch) >= 200:
                removed += redis_client.delete(*batch)
                batch.clear()
        if batch:
            removed += redis_client.delete(*batch)
    except Exception as exc:
        logger.warning("Redis prefix invalidation failed for %s: %s", pattern, exc)
    return removed


def cache_get_or_set(key: str, ttl_seconds: int, loader: Callable[[], T]) -> T:
    """Return cached JSON value if present; otherwise compute via `loader()`, cache, and return."""
    cached = cache_get_json(key)
    if cached is not None:
        return cached
    data = loader()
    cache_set_json(key, data, ttl_seconds=ttl_seconds)
    return data


def revoke_user_tokens(user_id: Any, timestamp_epoch: Optional[int] = None) -> bool:
    """
    Invalidate all JWTs issued for `user_id` prior to `timestamp_epoch` (defaults to now).
    TTL matches ACCESS_TOKEN_EXPIRE_MINUTES so keys self-expire after token lifetime.
    """
    import time

    ts = int(timestamp_epoch if timestamp_epoch is not None else time.time())
    ttl = max(60, int(settings.ACCESS_TOKEN_EXPIRE_MINUTES) * 60)
    try:
        redis_client.setex(f"revoked_before:{user_id}", ttl, str(ts))
        return True
    except Exception as exc:
        logger.warning("Failed to set token revocation cutoff for user %s: %s", user_id, exc)
        return False


def is_token_revoked_for_user(user_id: Any, issued_at: Any) -> bool:
    """Check whether a JWT's `iat` predates the user's `revoked_before:{user_id}` cutoff."""
    if issued_at is None:
        return False
    try:
        cutoff_raw = redis_client.get(f"revoked_before:{user_id}")
        if cutoff_raw is None:
            return False
        return int(issued_at) <= int(cutoff_raw)
    except Exception as exc:
        logger.warning("Failed checking user token revocation for %s: %s", user_id, exc)
        return False
