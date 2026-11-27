import time
from uuid import uuid4
from fastapi import HTTPException

from core.cache import (
    cache_delete,
    cache_get_json,
    cache_get_or_set,
    cache_invalidate_prefix,
    cache_set_json,
    is_token_revoked_for_user,
    revoke_user_tokens,
)
from core.rate_limiter import check_rate_limit
from core.redis import redis_client
from core.security import create_token, validate_token


def test_redis_cache_roundtrip_and_prefix_invalidation():
    prefix = f"test:cache:{uuid4().hex}:"
    k1 = f"{prefix}a"
    k2 = f"{prefix}b"

    assert cache_get_json(k1) is None
    assert cache_set_json(k1, {"hello": "world", "n": 42}, ttl_seconds=30) is True
    assert cache_set_json(k2, [1, 2, 3], ttl_seconds=30) is True
    assert cache_get_json(k1) == {"hello": "world", "n": 42}
    assert cache_get_json(k2) == [1, 2, 3]

    calls = 0

    def _loader():
        nonlocal calls
        calls += 1
        return {"loaded": True}

    k3 = f"{prefix}loader"
    assert cache_get_or_set(k3, 30, _loader) == {"loaded": True}
    assert cache_get_or_set(k3, 30, _loader) == {"loaded": True}
    assert calls == 1

    assert cache_delete(k1) is True
    assert cache_get_json(k1) is None

    removed = cache_invalidate_prefix(prefix)
    assert removed >= 2
    assert cache_get_json(k2) is None
    assert cache_get_json(k3) is None


def test_rate_limiter_unique_members_and_enforcement(monkeypatch):
    key = f"rate_limit:test:{uuid4().hex}"
    redis_client.delete(key)

    # Freeze time.time() to simulate concurrent requests in the same microsecond
    monkeypatch.setattr("core.rate_limiter.time.time", lambda: 1700000000.123456)

    allowed1, rem1, _ = check_rate_limit(key, limit=3, window=60)
    allowed2, rem2, _ = check_rate_limit(key, limit=3, window=60)
    allowed3, rem3, _ = check_rate_limit(key, limit=3, window=60)
    allowed4, rem4, reset4 = check_rate_limit(key, limit=3, window=60)

    assert (allowed1, rem1) == (True, 2)
    assert (allowed2, rem2) == (True, 1)
    assert (allowed3, rem3) == (True, 0)
    assert allowed4 is False
    assert rem4 == 0
    assert reset4 >= 1

    redis_client.delete(key)


def test_user_level_token_revocation():
    user_id = uuid4()
    token = create_token(user_id=user_id, role="Developer", tenant_id=uuid4())
    payload = validate_token(token)
    assert payload is not None

    assert is_token_revoked_for_user(user_id, payload["iat"]) is False

    # Revoke tokens issued at or before now + 5s
    assert revoke_user_tokens(user_id, timestamp_epoch=int(time.time()) + 5) is True
    assert is_token_revoked_for_user(user_id, payload["iat"]) is True

    redis_client.delete(f"revoked_before:{user_id}")


def test_cache_fail_open_when_redis_unavailable(monkeypatch):
    def _boom(*args, **kwargs):
        raise ConnectionError("Redis unavailable")

    monkeypatch.setattr(redis_client, "get", _boom)
    monkeypatch.setattr(redis_client, "setex", _boom)
    monkeypatch.setattr(redis_client, "delete", _boom)

    assert cache_get_json("any:key") is None
    assert cache_set_json("any:key", {"x": 1}, ttl_seconds=10) is False
    assert cache_delete("any:key") is False
    assert is_token_revoked_for_user(uuid4(), int(time.time())) is False
