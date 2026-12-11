from collections.abc import Generator
from datetime import date
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.deps import get_db
from app.core.config import get_settings
from app.core.security import hash_password
from app.db.base import Base
from app.db.models.audit_log import AuditLog
from app.db.models.auth import UserCredential
from app.db.models.employee import Employee
from app.db.models.grade import QuarterlyGrade
from app.db.models.quarter import Quarter
from app.db.models.user import User
from app.jobs.reminders import run_grading_window_reminders
from app.main import create_app
from app.schemas.notifications import PendingManagerItem
from app.tests.conftest import make_settings
from app.tests.helpers import open_current_window


@pytest.fixture
def db_session() -> Generator[Session, None, None]:
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, expire_on_commit=False)
    with factory() as session:
        yield session


@pytest.fixture
def test_app(db_session: Session) -> FastAPI:
    settings = make_settings(allowed_origins="http://localhost:5173", smtp_enabled=False)
    app = create_app(settings)

    def _override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    app.dependency_overrides[get_settings] = lambda: settings
    return app


@pytest.fixture
def client(test_app: FastAPI) -> TestClient:
    return TestClient(test_app, raise_server_exceptions=False)


def _create_user(db: Session, username: str, role: str) -> User:
    user = User(
        username=username,
        full_name=username.replace("_", " ").title(),
        email=f"{username}@example.com",
        role=role,
        is_active=True,
    )
    db.add(user)
    db.flush()
    db.add(UserCredential(user_id=user.id, password_hash=hash_password("Password123!")))
    db.commit()
    db.refresh(user)
    return user


def _login(client: TestClient, username: str) -> str:
    res = client.post(
        "/api/v1/auth/login",
        json={"username": username, "password": "Password123!"},
    )
    assert res.status_code == 200
    csrf_token = res.json()["csrf_token"]
    client.headers.update({"X-CSRF-Token": csrf_token})
    return csrf_token


def test_alerts_unauthenticated_returns_401(client: TestClient) -> None:
    res = client.get("/api/v1/notifications/alerts")
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "unauthorized"


def test_alerts_manager_with_pending_grades(client: TestClient, db_session: Session) -> None:
    open_current_window(db_session)
    mgr = _create_user(db_session, "eng_mgr", "Manager")

    # Add active employees assigned to manager
    emp1 = Employee(
        eid="E1001",
        employee_name="Alice Smith",
        joining_date=date(2025, 1, 1),
        manager_id=mgr.id,
        is_active=True,
    )
    emp2 = Employee(
        eid="E1002",
        employee_name="Bob Jones",
        joining_date=date(2025, 2, 1),
        manager_id=mgr.id,
        is_active=True,
    )
    db_session.add_all([emp1, emp2])
    db_session.commit()

    _login(client, "eng_mgr")

    res = client.get("/api/v1/notifications/alerts")
    assert res.status_code == 200
    alerts = res.json()
    assert len(alerts) >= 1
    first_alert = alerts[0]
    assert first_alert["pending_count"] == 2
    assert "Alice Smith" not in first_alert["message"]  # Privacy check
    assert "grading is open until" in first_alert["message"]
    assert first_alert["action_url"] == "/grading"


def test_pending_managers_restricted_to_payroll(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "sales_mgr", "Manager")
    _login(client, "sales_mgr")

    res = client.get("/api/v1/notifications/pending-managers")
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "forbidden"


def test_payroll_can_view_pending_managers_and_dispatch_reminders(
    client: TestClient, db_session: Session
) -> None:
    open_current_window(db_session)
    mgr = _create_user(db_session, "team_mgr", "Manager")
    emp = Employee(
        eid="E2001",
        employee_name="Carol White",
        joining_date=date(2025, 3, 1),
        manager_id=mgr.id,
        is_active=True,
    )
    db_session.add(emp)
    db_session.commit()

    _create_user(db_session, "payroll_officer", "Payroll")
    _login(client, "payroll_officer")

    # 1. Fetch pending managers
    get_res = client.get("/api/v1/notifications/pending-managers")
    assert get_res.status_code == 200
    pending_list = get_res.json()
    assert len(pending_list) >= 1
    assert any(m["manager_id"] == mgr.id for m in pending_list)

    # 2. Dispatch reminder to specific manager
    q2 = db_session.scalar(select(Quarter).where(Quarter.window_opened_at.is_not(None)))
    assert q2 is not None

    post_res = client.post(
        "/api/v1/notifications/send-reminders",
        json={"quarter_id": q2.id, "manager_id": mgr.id},
    )
    assert post_res.status_code == 200
    remind_data = post_res.json()
    assert remind_data["reminders_sent"] == 1
    assert mgr.full_name in remind_data["recipients"]
    assert remind_data["email_enabled"] is False
    assert remind_data["emails_accepted"] == remind_data["emails_failed"] == 0

    # 3. Check AuditLog entry
    audit = db_session.scalar(
        select(AuditLog).where(
            AuditLog.action == "grading_reminder_sent",
            AuditLog.entity_id == mgr.id,
        )
    )
    assert audit is not None
    assert audit.details["quarter_id"] == q2.id


def test_manual_email_reminders_only_target_pending_managers_and_deduplicate_retries(
    client: TestClient, test_app: FastAPI, db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    quarter = open_current_window(db_session)
    accepted = _create_user(db_session, "accepted_mgr", "Manager")
    unconfirmed = _create_user(db_session, "unconfirmed_mgr", "Manager")
    complete = _create_user(db_session, "complete_mgr", "Manager")
    inactive = _create_user(db_session, "inactive_mgr", "Manager")
    inactive.is_active = False
    admin = _create_user(db_session, "not_a_manager", "Admin")
    payroll = _create_user(db_session, "grade_payroll", "Payroll")
    employees = [
        Employee(
            eid=f"EMAIL-{manager.id}",
            employee_name="Fictional Employee",
            joining_date=date(2025, 1, 1),
            manager_id=manager.id,
            is_active=True,
        )
        for manager in (accepted, unconfirmed, complete, inactive, admin)
    ]
    db_session.add_all(employees)
    db_session.flush()
    db_session.add(
        QuarterlyGrade(
            employee_id=employees[2].id,
            quarter_id=quarter.id,
            grade="Grade A",
            graded_by=complete.id,
            status="Submitted",
        )
    )
    db_session.commit()

    test_app.dependency_overrides[get_settings] = lambda: make_settings(smtp_enabled=True)
    batches: list[list[int]] = []

    def fake_sender(
        _settings: object,
        managers: list[PendingManagerItem],
        _quarter_label: str,
        deadline: date,
    ) -> set[int]:
        batches.append([manager.manager_id for manager in managers])
        assert deadline == quarter.grading_end_date
        return {accepted.id}

    monkeypatch.setattr("app.services.notification_service.send_reminder_emails", fake_sender)
    url = "/api/v1/notifications/send-reminders"
    _login(client, payroll.username)
    for excluded in (complete, inactive, admin):
        assert client.post(url, json={"manager_id": excluded.id}).status_code == 400
    assert client.post(url, json={}, headers={"X-CSRF-Token": ""}).status_code == 403
    assert not batches

    request_id = str(uuid4())
    payload = {"quarter_id": quarter.id, "request_id": request_id}
    first = client.post(url, json=payload)
    assert first.status_code == 200
    result = first.json()
    assert set(result["recipient_ids"]) == {accepted.id, unconfirmed.id}
    assert result["email_enabled"] is True
    assert result["emails_accepted"] == result["emails_failed"] == 1
    assert client.post(url, json=payload).json() == result
    assert client.post(url, json={**payload, "manager_id": accepted.id}).status_code == 409
    assert len(batches) == 1

    events = db_session.scalars(select(AuditLog).where(AuditLog.request_id == request_id)).all()
    email_outcomes = {
        event.entity_id: event.action for event in events if "_email_" in event.action
    }
    assert email_outcomes == {
        accepted.id: "grading_reminder_email_accepted",
        unconfirmed.id: "grading_reminder_email_unconfirmed",
    }
    assert sum(event.action == "grading_reminder_sent" for event in events) == 2
    assert all("@example.com" not in str(event.details) for event in events)


def test_retry_of_unconfirmed_dispatch_does_not_send_again(
    client: TestClient, db_session: Session
) -> None:
    quarter = open_current_window(db_session)
    payroll = _create_user(db_session, "retry_payroll", "Payroll")
    request_id = str(uuid4())
    db_session.add(
        AuditLog(
            user_id=payroll.id,
            action="grading_reminder_started",
            entity_type="Quarter",
            entity_id=quarter.id,
            request_id=request_id,
            details={"requested_quarter_id": quarter.id, "manager_id": None},
        )
    )
    db_session.commit()
    _login(client, payroll.username)

    response = client.post(
        "/api/v1/notifications/send-reminders",
        json={"quarter_id": quarter.id, "request_id": request_id},
    )
    assert response.status_code == 409
    assert "outcome is not confirmed" in response.json()["error"]["message"]
    events = db_session.scalars(select(AuditLog).where(AuditLog.request_id == request_id)).all()
    assert len(events) == 1


def test_background_reminder_job(db_session: Session) -> None:
    open_current_window(db_session)
    mgr = _create_user(db_session, "batch_mgr", "Manager")
    emp = Employee(
        eid="E3001",
        employee_name="Dave Miller",
        joining_date=date(2025, 4, 1),
        manager_id=mgr.id,
        is_active=True,
    )
    db_session.add(emp)
    db_session.commit()

    count = run_grading_window_reminders(db_session)
    assert count >= 1

    audit = db_session.scalar(
        select(AuditLog).where(
            AuditLog.action == "automated_reminder_dispatched",
            AuditLog.entity_id == mgr.id,
        )
    )
    assert audit is not None
    assert audit.user_id is None  # System action
