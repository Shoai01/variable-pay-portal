from concurrent.futures import ThreadPoolExecutor
from datetime import date
from threading import Event
from uuid import uuid4

import pytest
from sqlalchemy import Engine, select
from sqlalchemy.orm import Session

from app.core.errors import ConflictError
from app.db.models import AuditLog, Employee, User
from app.schemas.notifications import SendReminderRequest, SendReminderResponse
from app.services.notification_service import send_grading_reminders
from app.tests.conftest import make_settings
from app.tests.helpers import open_current_window


def test_pending_dispatch_is_claimed_before_contacting_relay(
    engine: Engine, session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    quarter = open_current_window(session)
    manager = User(
        username="manager", full_name="Test Manager", email="manager@example.test", role="Manager"
    )
    payroll = User(
        username="payroll", full_name="Test Payroll", email="payroll@example.test", role="Payroll"
    )
    session.add_all([manager, payroll])
    session.flush()
    session.add(
        Employee(
            eid="REMIND-1",
            employee_name="Fictional Employee",
            manager_id=manager.id,
            joining_date=date(2025, 1, 1),
        )
    )
    session.commit()

    manager_id, payroll_id = manager.id, payroll.id
    request_id = uuid4()
    request = SendReminderRequest(quarter_id=quarter.id, request_id=request_id)
    settings = make_settings(smtp_enabled=True)
    relay_started = Event()
    finish_delivery = Event()
    calls: list[int] = []

    def sender(*_args: object) -> set[int]:
        calls.append(manager_id)
        relay_started.set()
        assert finish_delivery.wait(timeout=15)
        return {manager_id}

    monkeypatch.setattr("app.services.notification_service.send_reminder_emails", sender)

    def dispatch() -> SendReminderResponse:
        with Session(engine) as db:
            actor = db.get(User, payroll_id)
            assert actor is not None
            return send_grading_reminders(db, actor, request, settings)

    with ThreadPoolExecutor() as pool:
        first = pool.submit(dispatch)
        try:
            assert relay_started.wait(timeout=10)
            with pytest.raises(ConflictError, match="outcome is not confirmed"):
                pool.submit(dispatch).result(timeout=10)
        finally:
            finish_delivery.set()
        completed = first.result(timeout=10)

    assert completed.emails_accepted == 1
    assert dispatch() == completed
    assert calls == [manager_id]
    events = session.scalars(select(AuditLog).where(AuditLog.request_id == str(request_id))).all()
    assert {event.action for event in events} == {
        "grading_reminder_started",
        "grading_reminder_sent",
        "grading_reminder_email_accepted",
        "grading_reminder_finished",
    }
