from datetime import date
from smtplib import SMTPRecipientsRefused
from unittest.mock import patch

from app.schemas.notifications import PendingManagerItem
from app.services.reminder_email_service import send_reminder_emails
from app.tests.conftest import make_settings


def _manager(manager_id: int, address: str) -> PendingManagerItem:
    return PendingManagerItem(
        manager_id=manager_id,
        manager_name="Fictional Manager",
        manager_email=address,
        total_assigned=5,
        submitted_count=3,
        pending_count=2,
    )


def test_only_valid_addresses_are_sent_and_refused_email_does_not_stop_the_batch() -> None:
    settings = make_settings(
        smtp_enabled=True,
        smtp_host="relay.example.test",
        smtp_from_email="portal@example.test",
        smtp_user="example-user",
        smtp_password="test-only-password",
        frontend_base_url="https://portal.example.test",
    )
    managers = [
        _manager(1, "refused@example.test"),
        _manager(2, "accepted@example.test"),
        _manager(3, "wrong@example.test\nBcc:other@example.test"),
    ]

    with patch("app.services.reminder_email_service.smtplib.SMTP") as smtp:
        relay = smtp.return_value.__enter__.return_value
        relay.send_message.side_effect = [SMTPRecipientsRefused({}), {}]
        got = send_reminder_emails(settings, managers, "FY27 Q3", date(2026, 12, 20))

    assert got == {2}
    smtp.assert_called_once_with("relay.example.test", 587, timeout=10)
    relay.starttls.assert_called_once()
    relay.login.assert_called_once_with("example-user", "test-only-password")
    assert relay.send_message.call_count == 2
    message = relay.send_message.call_args.args[0]
    assert message["To"] == "accepted@example.test"
    assert message["From"] == "portal@example.test"
    body = message.get_content()
    assert "2 employee grades" in body
    assert "20 Dec 2026" in body
    assert "https://portal.example.test" in body
    assert "Fictional Manager" not in body


def test_relay_connection_failure_returns_no_confirmed_acceptance() -> None:
    with patch("app.services.reminder_email_service.smtplib.SMTP", side_effect=TimeoutError()):
        accepted = send_reminder_emails(
            make_settings(smtp_enabled=True),
            [_manager(1, "recipient@example.test")],
            "FY27 Q3",
            date(2026, 12, 20),
        )

    assert not accepted
