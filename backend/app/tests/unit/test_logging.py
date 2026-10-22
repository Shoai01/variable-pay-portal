import json
import logging
import sys

from app.core.logging import REDACTED, JsonFormatter, redact_text, request_id_var


def _format(message: str, **extra: object) -> dict[str, object]:
    record = logging.LogRecord("test", logging.INFO, __file__, 1, message, (), None)
    for key, value in extra.items():
        setattr(record, key, value)
    return json.loads(JsonFormatter().format(record))  # type: ignore[no-any-return]


def test_url_credentials_are_redacted() -> None:
    text = redact_text("connecting to postgresql+psycopg://app_user:hunter2@db:5432/x")
    assert "hunter2" not in text
    assert "app_user" in text


def test_bearer_tokens_and_key_values_are_redacted() -> None:
    text = redact_text("Authorization: Bearer abc.def.ghi password=hunter2 token: xyz")
    assert "abc.def.ghi" not in text
    assert "hunter2" not in text
    assert "xyz" not in text


def test_sensitive_extra_fields_are_redacted() -> None:
    entry = _format("event", password="hunter2", salary_amount=100000, status=200)
    assert entry["password"] == REDACTED
    assert entry["salary_amount"] == REDACTED
    assert entry["status"] == 200


def test_nested_extra_values_are_redacted() -> None:
    entry = _format("event", payload={"user": "a", "api_key": "k", "note": "token=zzz"})
    assert entry["payload"] == {"user": "a", "api_key": REDACTED, "note": f"token={REDACTED}"}


def test_request_id_is_included_when_set() -> None:
    token = request_id_var.set("req-12345678")
    try:
        assert _format("event")["request_id"] == "req-12345678"
    finally:
        request_id_var.reset(token)


def test_exception_message_and_traceback_are_not_logged() -> None:
    try:
        raise ValueError("secret SQL: SELECT * FROM salary")
    except ValueError:
        record = logging.LogRecord("test", logging.ERROR, __file__, 1, "failed", (), sys.exc_info())
    output = JsonFormatter().format(record)
    assert json.loads(output)["exception_type"] == "ValueError"
    assert "SELECT" not in output
    assert "Traceback" not in output
