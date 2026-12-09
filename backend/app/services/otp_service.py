"""OTP generation, storage, expiry, and attempt limiting."""
import secrets
import string
import time
import hashlib
import hmac

from app.core.config import settings
from app.db.redis_client import get_redis

# Development-only fallback when OTP_MODE=mock and Redis is not running.
_memory_codes: dict[str, tuple[str, float]] = {}
_memory_attempts: dict[str, int] = {}
_memory_cooldowns: dict[str, float] = {}
_email_memory_codes: dict[str, tuple[str, float]] = {}
_email_memory_attempts: dict[str, int] = {}
_email_memory_cooldowns: dict[str, float] = {}


def _normalize_phone_number(phone_number: str) -> str:
    """Normalize phone number by removing country code and special characters."""
    # Remove +977 country code if present
    if phone_number.startswith("+977"):
        phone_number = phone_number[4:]
    # Remove any other + prefix
    elif phone_number.startswith("+"):
        phone_number = phone_number[1:]
    # Remove any non-digit characters
    phone_number = ''.join(c for c in phone_number if c.isdigit())
    return phone_number


def _otp_key(phone_number: str) -> str:
    return f"otp:{_normalize_phone_number(phone_number)}"


def _attempts_key(phone_number: str) -> str:
    return f"otp_attempts:{_normalize_phone_number(phone_number)}"


def _cooldown_key(phone_number: str) -> str:
    return f"otp_cooldown:{_normalize_phone_number(phone_number)}"


def _email_identifier(email: str) -> str:
    normalized = email.strip().lower()
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()


def _email_otp_key(email: str) -> str:
    return f"email_otp:{_email_identifier(email)}"


def _email_attempts_key(email: str) -> str:
    return f"email_otp_attempts:{_email_identifier(email)}"


def _email_cooldown_key(email: str) -> str:
    return f"email_otp_cooldown:{_email_identifier(email)}"


def _mock_mode() -> bool:
    return (settings.OTP_MODE or "mock").lower() == "mock"


def generate_otp_code() -> str:
    # Use constant OTP for testing if TEST_OTP_CODE is set
    if settings.TEST_OTP_CODE:
        return settings.TEST_OTP_CODE
    return "".join(secrets.choice(string.digits) for _ in range(settings.OTP_LENGTH))


async def is_email_on_cooldown(email: str) -> bool:
    key = _email_identifier(email)
    if _mock_mode():
        return _email_memory_cooldowns.get(key, 0) > time.monotonic()
    return await get_redis().exists(_email_cooldown_key(email)) == 1


async def store_email_otp(email: str, otp_code: str) -> None:
    key = _email_identifier(email)
    if _mock_mode():
        now = time.monotonic()
        _email_memory_codes[key] = (otp_code, now + settings.OTP_EXPIRE_SECONDS)
        _email_memory_cooldowns[key] = now + settings.OTP_RESEND_COOLDOWN_SECONDS
        _email_memory_attempts.pop(key, None)
        return

    redis = get_redis()
    await redis.set(_email_otp_key(email), otp_code, ex=settings.OTP_EXPIRE_SECONDS)
    await redis.set(_email_cooldown_key(email), "1", ex=settings.OTP_RESEND_COOLDOWN_SECONDS)
    await redis.delete(_email_attempts_key(email))


async def clear_email_otp(email: str) -> None:
    key = _email_identifier(email)
    if _mock_mode():
        _email_memory_codes.pop(key, None)
        _email_memory_attempts.pop(key, None)
        _email_memory_cooldowns.pop(key, None)
        return
    await get_redis().delete(
        _email_otp_key(email),
        _email_attempts_key(email),
        _email_cooldown_key(email),
    )


async def verify_email_otp(email: str, submitted_code: str) -> tuple[bool, str]:
    key = _email_identifier(email)
    if _mock_mode():
        record = _email_memory_codes.get(key)
        if not record or record[1] <= time.monotonic():
            _email_memory_codes.pop(key, None)
            return False, "expired_or_not_found"
        attempts = _email_memory_attempts.get(key, 0) + 1
        _email_memory_attempts[key] = attempts
        if attempts > settings.OTP_MAX_ATTEMPTS:
            _email_memory_codes.pop(key, None)
            return False, "too_many_attempts"
        if not hmac.compare_digest(submitted_code, record[0]):
            return False, "incorrect"
        _email_memory_codes.pop(key, None)
        _email_memory_attempts.pop(key, None)
        return True, ""

    redis = get_redis()
    stored_code = await redis.get(_email_otp_key(email))
    if stored_code is None:
        return False, "expired_or_not_found"
    if isinstance(stored_code, bytes):
        stored_code = stored_code.decode("utf-8")
    attempts = await redis.incr(_email_attempts_key(email))
    if attempts == 1:
        await redis.expire(_email_attempts_key(email), settings.OTP_EXPIRE_SECONDS)
    if attempts > settings.OTP_MAX_ATTEMPTS:
        await redis.delete(_email_otp_key(email))
        return False, "too_many_attempts"
    if not hmac.compare_digest(submitted_code, stored_code):
        return False, "incorrect"
    await redis.delete(_email_otp_key(email), _email_attempts_key(email))
    return True, ""


async def is_on_cooldown(phone_number: str) -> bool:
    normalized = _normalize_phone_number(phone_number)
    # Always use in-memory storage in mock mode
    if _mock_mode():
        return _memory_cooldowns.get(normalized, 0) > time.monotonic()
    
    try:
        return await get_redis().exists(_cooldown_key(phone_number)) == 1
    except Exception:
        raise


async def store_otp(phone_number: str, otp_code: str) -> None:
    normalized = _normalize_phone_number(phone_number)
    # Always use in-memory storage in mock mode
    if _mock_mode():
        now = time.monotonic()
        _memory_codes[normalized] = (otp_code, now + settings.OTP_EXPIRE_SECONDS)
        _memory_cooldowns[normalized] = now + settings.OTP_RESEND_COOLDOWN_SECONDS
        _memory_attempts.pop(normalized, None)
        return
    
    try:
        r = get_redis()
        await r.set(_otp_key(phone_number), otp_code, ex=settings.OTP_EXPIRE_SECONDS)
        await r.set(_cooldown_key(phone_number), "1", ex=settings.OTP_RESEND_COOLDOWN_SECONDS)
        await r.delete(_attempts_key(phone_number))
    except Exception:
        raise


async def verify_otp(phone_number: str, submitted_code: str) -> tuple[bool, str]:
    """Return (success, reason) and enforce expiry, single-use, and max attempts."""
    normalized = _normalize_phone_number(phone_number)
    
    # Always use in-memory storage in mock mode
    if _mock_mode():
        record = _memory_codes.get(normalized)
        if not record or record[1] <= time.monotonic():
            _memory_codes.pop(normalized, None)
            return False, "expired_or_not_found"
        attempts = _memory_attempts.get(normalized, 0) + 1
        _memory_attempts[normalized] = attempts
        if attempts > settings.OTP_MAX_ATTEMPTS:
            _memory_codes.pop(normalized, None)
            return False, "too_many_attempts"
        if submitted_code != record[0]:
            return False, "incorrect"
        _memory_codes.pop(normalized, None)
        _memory_attempts.pop(normalized, None)
        return True, ""
    
    try:
        r = get_redis()
        stored_code = await r.get(_otp_key(phone_number))
        if stored_code is None:
            return False, "expired_or_not_found"
        attempts = await r.incr(_attempts_key(phone_number))
        if attempts == 1:
            await r.expire(_attempts_key(phone_number), settings.OTP_EXPIRE_SECONDS)
        if attempts > settings.OTP_MAX_ATTEMPTS:
            await r.delete(_otp_key(phone_number))
            return False, "too_many_attempts"
        if submitted_code != stored_code:
            return False, "incorrect"
        await r.delete(_otp_key(phone_number))
        await r.delete(_attempts_key(phone_number))
        return True, ""
    except Exception:
        raise
