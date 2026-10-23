from collections.abc import Generator
from datetime import date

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
from app.db.models.quarter import Quarter
from app.db.models.user import User
from app.jobs.reminders import run_grading_window_reminders
from app.main import create_app
from app.services.grading_service import ensure_default_quarters
from app.tests.conftest import make_settings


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
    settings = make_settings(allowed_origins="http://localhost:5173")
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
    ensure_default_quarters(db_session)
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
    assert "grading closes in" in first_alert["message"]
    assert first_alert["action_url"] == "/grading"


def test_pending_managers_restricted_to_payroll_and_admin(
    client: TestClient, db_session: Session
) -> None:
    _create_user(db_session, "sales_mgr", "Manager")
    _login(client, "sales_mgr")

    res = client.get("/api/v1/notifications/pending-managers")
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "forbidden"


def test_payroll_can_view_pending_managers_and_dispatch_reminders(
    client: TestClient, db_session: Session
) -> None:
    ensure_default_quarters(db_session)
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
    q2 = db_session.scalar(
        select(Quarter).where(Quarter.financial_year == "FY27", Quarter.quarter == "Q2")
    )
    assert q2 is not None

    post_res = client.post(
        "/api/v1/notifications/send-reminders",
        json={"quarter_id": q2.id, "manager_id": mgr.id},
    )
    assert post_res.status_code == 200
    remind_data = post_res.json()
    assert remind_data["reminders_sent"] == 1
    assert mgr.full_name in remind_data["recipients"]

    # 3. Check AuditLog entry
    audit = db_session.scalar(
        select(AuditLog).where(
            AuditLog.action == "grading_reminder_sent",
            AuditLog.entity_id == mgr.id,
        )
    )
    assert audit is not None
    assert audit.details["quarter_id"] == q2.id


def test_background_reminder_job(db_session: Session) -> None:
    ensure_default_quarters(db_session)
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
