from app.core.security import (
    compare_digest,
    generate_token,
    hash_password,
    hash_token,
    verify_password,
)


def test_password_hashing_and_verification() -> None:
    password = "CorrectHorseBatteryStaple123!"
    hashed = hash_password(password)

    assert hashed.startswith("$argon2id$")
    assert verify_password(hashed, password) is True
    assert verify_password(hashed, "wrong-password") is False


def test_verify_password_timing_defense_on_none_hash() -> None:
    assert verify_password(None, "any-password") is False


def test_token_generation_and_hashing() -> None:
    token1 = generate_token(32)
    token2 = generate_token(32)

    assert token1 != token2
    h1 = hash_token(token1)
    h2 = hash_token(token1)

    assert len(h1) == 64
    assert h1 == h2  # Deterministic
    assert hash_token(token2) != h1


def test_compare_digest() -> None:
    assert compare_digest("secret_token_123", "secret_token_123") is True
    assert compare_digest("secret_token_123", "secret_token_456") is False
