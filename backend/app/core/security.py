import hashlib
import secrets

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

_hasher = PasswordHasher()
# Precomputed dummy hash ensures verify_password timing is identical for unknown usernames
_DUMMY_HASH = _hasher.hash("dummy-non-empty-password-for-timing-defense")  # noqa: S105


def hash_password(password: str) -> str:
    """Hash password using Argon2id."""
    return _hasher.hash(password)


def verify_password(hash_value: str | None, password: str) -> bool:
    """Verify password against hash.

    If hash_value is None, runs against dummy hash to prevent timing attacks.
    """
    target = hash_value or _DUMMY_HASH
    try:
        valid = _hasher.verify(target, password)
        return valid if hash_value is not None else False
    except VerifyMismatchError:
        return False


def generate_token(nbytes: int = 32) -> str:
    """Generate cryptographically secure random url-safe string."""
    return secrets.token_urlsafe(nbytes)


def hash_token(raw_token: str) -> str:
    """Hash token using SHA-256 for secure database storage."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def compare_digest(a: str, b: str) -> bool:
    """Constant-time string comparison."""
    return secrets.compare_digest(a, b)
