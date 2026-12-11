"""SMTP transport for grading reminders."""

import smtplib
import ssl
from datetime import date
from email.errors import HeaderParseError
from email.headerregistry import Address
from email.message import EmailMessage

from app.core.config import Settings
from app.schemas.notifications import PendingManagerItem


def send_reminder_emails(
    settings: Settings,
    managers: list[PendingManagerItem],
    quarter_label: str,
    deadline: date,
) -> set[int]:
    """Return the manager IDs whose mail the relay accepted during this request."""
    messages: dict[int, EmailMessage] = {}
    for manager in managers:
        try:
            address = Address(addr_spec=manager.manager_email)
            if not (address.username and address.domain):
                continue
            message = EmailMessage()
            message["From"] = Address(addr_spec=settings.smtp_from_email)
            message["To"] = address
            message["Subject"] = f"Grading reminder for {quarter_label}"
            unit = "grade" if manager.pending_count == 1 else "grades"
            message.set_content(
                f"You have {manager.pending_count} employee {unit} awaiting submission "
                f"for {quarter_label}.\n"
                f"The grading window closes on {deadline:%d %b %Y}.\n\n"
                f"Sign in and open Quarterly Grading: {settings.frontend_base_url}\n"
            )
            messages[manager.manager_id] = message
        except (HeaderParseError, ValueError):
            continue

    accepted: set[int] = set()
    if not messages:
        return accepted

    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as relay:
            if settings.smtp_tls:
                relay.starttls(context=ssl.create_default_context())
            if settings.smtp_user and settings.smtp_password:
                relay.login(settings.smtp_user, settings.smtp_password.get_secret_value())
            for manager_id, message in messages.items():
                try:
                    refused = relay.send_message(message)
                except (smtplib.SMTPRecipientsRefused, smtplib.SMTPDataError):
                    continue
                if not refused:
                    accepted.add(manager_id)
    except (OSError, UnicodeError, ValueError):
        # A disconnected relay may have accepted a message without returning a result.
        # Report only confirmed acceptances and leave retry decisions to Payroll.
        pass
    return accepted
