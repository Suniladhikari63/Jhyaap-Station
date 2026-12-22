"""
Thin async Redis wrapper. OTP codes are stored here with a TTL,
so they auto-expire instead of needing manual cleanup.
"""
import redis.asyncio as redis
import redis as sync_redis
from app.core.config import settings

_redis_client: redis.Redis | None = None
_sync_redis_client: sync_redis.Redis | None = None


def get_redis() -> redis.Redis:
    global _redis_client
    if _redis_client is None:
        _redis_client = redis.from_url(settings.REDIS_URL, decode_responses=True)
    return _redis_client


def get_sync_redis() -> sync_redis.Redis:
    global _sync_redis_client
    if _sync_redis_client is None:
        _sync_redis_client = sync_redis.from_url(
            settings.REDIS_URL,
            decode_responses=True,
        )
    return _sync_redis_client