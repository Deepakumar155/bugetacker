
from core.redis import redis_client


def test_redis_set_get():

    redis_client.set("learning:name", "Deepak")

    value = redis_client.get("learning:name")

    assert value == "Deepak"


def test_redis_delete():

    redis_client.set("learning:delete", "temporary")

    redis_client.delete("learning:delete")

    value = redis_client.get("learning:delete")

    assert value is None


def test_redis_expire_and_ttl():

    redis_client.set("learning:token", "revoked")

    redis_client.expire("learning:token", 60)

    remaining = redis_client.ttl("learning:token")

    assert remaining > 0
    assert remaining <= 60
