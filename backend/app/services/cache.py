import json
import logging
from typing import Any

from redis.exceptions import RedisError

from app.db.redis_client import get_sync_redis

logger = logging.getLogger(__name__)


def get_json(key: str) -> Any:
    try:
        value = get_sync_redis().get(key)
        if value is None:
            return None
        return json.loads(value)
    except (RedisError, ValueError, TypeError, json.JSONDecodeError) as error:
        logger.warning("Redis cache read failed for %s (%s)", key, type(error).__name__)
        return None


def set_json(key: str, value: Any, ttl_seconds: int = 60) -> bool:
    try:
        serialized = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
        get_sync_redis().set(key, serialized, ex=ttl_seconds)
        return True
    except (RedisError, ValueError, TypeError) as error:
        logger.warning("Redis cache write failed for %s (%s)", key, type(error).__name__)
        return False


def delete(key: str) -> bool:
    try:
        get_sync_redis().delete(key)
        return True
    except (RedisError, ValueError) as error:
        logger.warning("Redis cache delete failed for %s (%s)", key, type(error).__name__)
        return False


def delete_pattern(pattern: str) -> bool:
    try:
        redis_client = get_sync_redis()
        keys = list(redis_client.scan_iter(match=pattern))
        if keys:
            redis_client.delete(*keys)
        return True
    except (RedisError, ValueError) as error:
        logger.warning("Redis cache pattern delete failed for %s (%s)", pattern, type(error).__name__)
        return False
