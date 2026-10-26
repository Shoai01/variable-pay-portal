"""Payroll-controlled grading windows: open, schedule, re-date, close, and who is notified."""

from collections.abc import Generator
from datetime import UTC, date, datetime, timedelta

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.exc import IntegrityError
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
from app.main import create_app
from app.services.quarter_service import (
    business_today,
    days_remaining,
    ensure_default_quarters,
    resolve_default_quarter,
    window_status,
)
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


def _client(test_app: FastAPI) -> TestClient:
    return TestClient(test_app, raise_server_exceptions=False)


@pytest.fixture
def client(test_app: FastAPI) -> TestClient:
    return _client(test_app)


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


def _login(client: TestClient, username: str) -> None:
    res = client.post("/api/v1/auth/login", json={"username": username, "password": "Password123!"})
    assert res.status_code == 200
    client.headers.update({"X-CSRF-Token": res.json()["csrf_token"]})


def _current_quarter(db: Session) -> Quarter:
    ensure_default_quarters(db)
    quarter = resolve_default_quarter(db, business_today())
    assert quarter is not None
    return quarter


def _employee(db: Session, eid: str, manager: User) -> Employee:
    emp = Employee(
        eid=eid,
        employee_name=f"Employee {eid}",
        joining_date=date(2024, 1, 1),
        manager_id=manager.id,
        is_active=True,
    )
    db.add(emp)
    db.commit()
    return emp


def _open_url(quarter_id: int) -> str:
    return f"/api/v1/grading/quarters/{quarter_id}/window/open"


def _close_url(quarter_id: int) -> str:
    return f"/api/v1/grading/quarters/{quarter_id}/window/close"


def _grade_payload(quarter_id: int, emp: Employee) -> dict[str, object]:
    return {
        "quarter_id": quarter_id,
        "status": "Submitted",
        "items": [{"employee_id": emp.id, "grade": "Grade A"}],
    }


# --- window status rules ------------------------------------------------------------------


def _quarter(**overrides: object) -> Quarter:
    values: dict[str, object] = {
        "financial_year": "FY27",
        "quarter": "Q1",
        "start_date": date(2026, 4, 1),
        "end_date": date(2026, 6, 30),
    }
    values.update(overrides)
    return Quarter(**values)  # type: ignore[arg-type]


def test_window_status_lifecycle() -> None:
    opened = datetime.now(UTC)
    start, end = date(2026, 7, 10), date(2026, 7, 29)
    q = _quarter(grading_start_date=start, grading_end_date=end, window_opened_at=opened)

    assert window_status(_quarter(), date(2026, 3, 31)) == "Upcoming"
    assert window_status(_quarter(), date(2026, 7, 1)) == "Not Opened"
    assert window_status(q, date(2026, 7, 9)) == "Scheduled"
    assert window_status(q, start) == "Open"
    assert window_status(q, end) == "Open"
    assert window_status(q, end + timedelta(days=1)) == "Closed"

    q.window_closed_at = opened
    assert window_status(q, date(2026, 7, 15)) == "Closed"


def test_a_quarter_that_has_not_started_is_upcoming_even_if_a_window_is_stored() -> None:
    q = _quarter(
        start_date=date(2027, 1, 1),
        end_date=date(2027, 3, 31),
        grading_start_date=date(2027, 4, 1),
        grading_end_date=date(2027, 4, 21),
        window_opened_at=datetime.now(UTC),
    )
    assert window_status(q, date(2026, 10, 26)) == "Upcoming"


def test_days_remaining_counts_today_and_the_last_day() -> None:
    q = _quarter(
        grading_start_date=date(2026, 7, 1),
        grading_end_date=date(2026, 7, 20),
        window_opened_at=datetime.now(UTC),
    )
    assert days_remaining(q, date(2026, 7, 1)) == 20
    assert days_remaining(q, date(2026, 7, 20)) == 1
    assert days_remaining(q, date(2026, 7, 21)) is None


# --- seeding ------------------------------------------------------------------------------


def test_default_quarters_have_no_window_and_cover_the_current_financial_year(
    client: TestClient, db_session: Session
) -> None:
    _create_user(db_session, "mgr_seed", "Manager")
    _login(client, "mgr_seed")

    quarters = client.get("/api/v1/grading/quarters").json()

    assert all(q["grading_start_date"] is None for q in quarters)
    assert not any(q["is_window_open"] for q in quarters)
    assert sum(1 for q in quarters if q["is_current"]) == 1
    financial_years = {q["financial_year"] for q in quarters}
    assert "FY27" in financial_years
    assert "FY26" not in financial_years


# --- opening ------------------------------------------------------------------------------


def test_payroll_opens_a_default_20_day_window(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "payroll_a", "Payroll")
    quarter = _current_quarter(db_session)
    _login(client, "payroll_a")
    today = business_today()

    res = client.post(_open_url(quarter.id), json={})

    assert res.status_code == 200
    body = res.json()
    assert body["quarter"]["status"] == "Open"
    assert body["quarter"]["is_window_open"] is True
    assert body["quarter"]["grading_start_date"] == today.isoformat()
    assert body["quarter"]["grading_end_date"] == (today + timedelta(days=19)).isoformat()
    assert body["quarter"]["days_remaining"] == 20
    audit = db_session.scalar(select(AuditLog).where(AuditLog.action == "grading_window_opened"))
    assert audit is not None and audit.entity_id == quarter.id


def test_payroll_opens_a_custom_window(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "payroll_b", "Payroll")
    quarter = _current_quarter(db_session)
    _login(client, "payroll_b")
    today = business_today()
    end = today + timedelta(days=9)

    res = client.post(_open_url(quarter.id), json={"end_date": end.isoformat()})

    assert res.status_code == 200
    assert res.json()["quarter"]["grading_end_date"] == end.isoformat()
    assert res.json()["quarter"]["days_remaining"] == 10


def test_managers_cannot_open_or_close_windows(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "mgr_denied", "Manager")
    quarter = _current_quarter(db_session)
    _login(client, "mgr_denied")

    assert client.post(_open_url(quarter.id), json={}).status_code == 403
    assert client.post(_close_url(quarter.id)).status_code == 403
    db_session.refresh(quarter)
    assert quarter.window_opened_at is None


def test_opening_requires_csrf(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "payroll_csrf", "Payroll")
    quarter = _current_quarter(db_session)
    _login(client, "payroll_csrf")
    del client.headers["X-CSRF-Token"]

    assert client.post(_open_url(quarter.id), json={}).status_code == 403


def test_open_rejects_bad_dates(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "payroll_c", "Payroll")
    quarter = _current_quarter(db_session)
    _login(client, "payroll_c")
    today = business_today()

    past_start = client.post(
        _open_url(quarter.id), json={"start_date": (today - timedelta(days=1)).isoformat()}
    )
    end_before_start = client.post(
        _open_url(quarter.id),
        json={
            "start_date": (today + timedelta(days=5)).isoformat(),
            "end_date": (today + timedelta(days=2)).isoformat(),
        },
    )
    too_long = client.post(
        _open_url(quarter.id), json={"end_date": (today + timedelta(days=120)).isoformat()}
    )

    assert past_start.status_code == 400
    assert end_before_start.status_code == 400
    assert too_long.status_code == 400
    db_session.refresh(quarter)
    assert quarter.window_opened_at is None


def test_cannot_open_a_window_for_a_quarter_that_has_not_started(
    client: TestClient, db_session: Session
) -> None:
    _create_user(db_session, "payroll_d", "Payroll")
    ensure_default_quarters(db_session)
    future = db_session.scalar(
        select(Quarter).where(Quarter.start_date > business_today()).order_by(Quarter.start_date)
    )
    assert future is not None
    _login(client, "payroll_d")

    res = client.post(_open_url(future.id), json={})

    assert res.status_code == 400
    assert "cannot be opened yet" in res.json()["error"]["message"]


def test_only_one_window_can_be_open_at_a_time(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "payroll_e", "Payroll")
    current = _current_quarter(db_session)
    previous = db_session.scalar(
        select(Quarter)
        .where(Quarter.end_date < current.start_date)
        .order_by(Quarter.end_date.desc())
    )
    assert previous is not None
    _login(client, "payroll_e")

    assert client.post(_open_url(current.id), json={}).status_code == 200
    clash = client.post(_open_url(previous.id), json={})

    assert clash.status_code == 409
    assert "Close it before opening another" in clash.json()["error"]["message"]

    assert client.post(_close_url(current.id)).status_code == 200
    assert client.post(_open_url(previous.id), json={}).status_code == 200


def test_reopening_an_open_window_changes_the_end_date_and_keeps_the_start(
    client: TestClient, db_session: Session
) -> None:
    _create_user(db_session, "payroll_f", "Payroll")
    quarter = _current_quarter(db_session)
    _login(client, "payroll_f")
    today = business_today()
    client.post(_open_url(quarter.id), json={})

    res = client.post(
        _open_url(quarter.id), json={"end_date": (today + timedelta(days=30)).isoformat()}
    )

    assert res.status_code == 200
    assert res.json()["quarter"]["grading_start_date"] == today.isoformat()
    assert res.json()["quarter"]["days_remaining"] == 31
    audit = db_session.scalar(select(AuditLog).where(AuditLog.action == "grading_window_updated"))
    assert audit is not None


# --- grading is gated by the window -------------------------------------------------------


def test_manager_cannot_grade_until_payroll_opens_the_window(
    client: TestClient, db_session: Session, test_app: FastAPI
) -> None:
    mgr = _create_user(db_session, "mgr_gate", "Manager")
    _create_user(db_session, "payroll_g", "Payroll")
    emp = _employee(db_session, "E100", mgr)
    quarter = _current_quarter(db_session)

    _login(client, "mgr_gate")
    sheet = client.get(f"/api/v1/grading/sheet?quarter_id={quarter.id}").json()
    assert sheet["quarter"]["status"] == "Not Opened"
    assert sheet["can_submit"] is False
    blocked = client.post("/api/v1/grading/save", json=_grade_payload(quarter.id, emp))
    assert blocked.status_code == 400
    assert "has not been opened by Payroll" in blocked.json()["error"]["message"]

    payroll = _client(test_app)
    _login(payroll, "payroll_g")
    assert payroll.post(_open_url(quarter.id), json={}).status_code == 200

    sheet = client.get(f"/api/v1/grading/sheet?quarter_id={quarter.id}").json()
    assert sheet["can_submit"] is True
    saved = client.post("/api/v1/grading/save", json=_grade_payload(quarter.id, emp))
    assert saved.status_code == 200


def test_payroll_closing_a_window_stops_grading_and_alerts(
    client: TestClient, db_session: Session, test_app: FastAPI
) -> None:
    mgr = _create_user(db_session, "mgr_close", "Manager")
    _create_user(db_session, "payroll_h", "Payroll")
    emp = _employee(db_session, "E200", mgr)
    quarter = _current_quarter(db_session)
    payroll = _client(test_app)
    _login(payroll, "payroll_h")
    payroll.post(_open_url(quarter.id), json={})
    _login(client, "mgr_close")
    assert len(client.get("/api/v1/notifications/alerts").json()) == 1

    closed = payroll.post(_close_url(quarter.id))

    assert closed.status_code == 200
    assert closed.json()["quarter"]["status"] == "Closed"
    assert client.get("/api/v1/notifications/alerts").json() == []
    res = client.post("/api/v1/grading/save", json=_grade_payload(quarter.id, emp))
    assert res.status_code == 400
    assert "is closed" in res.json()["error"]["message"]
    assert payroll.post(_close_url(quarter.id)).status_code == 400  # already closed


# --- notifications ------------------------------------------------------------------------


def test_managers_with_pending_grades_are_alerted_when_a_window_opens(
    client: TestClient, db_session: Session, test_app: FastAPI
) -> None:
    mgr = _create_user(db_session, "mgr_alert", "Manager")
    _create_user(db_session, "mgr_idle", "Manager")
    _create_user(db_session, "payroll_i", "Payroll")
    _employee(db_session, "E300", mgr)
    _employee(db_session, "E301", mgr)
    quarter = _current_quarter(db_session)

    _login(client, "mgr_alert")
    assert client.get("/api/v1/notifications/alerts").json() == []

    payroll = _client(test_app)
    _login(payroll, "payroll_i")
    opened = payroll.post(_open_url(quarter.id), json={})
    assert opened.json()["managers_notified"] == 1  # mgr_idle has no team

    alerts = client.get("/api/v1/notifications/alerts").json()
    assert len(alerts) == 1
    assert alerts[0]["window_status"] == "Open"
    assert alerts[0]["pending_count"] == 2
    assert alerts[0]["days_remaining"] == 20
    assert alerts[0]["action_url"] == "/grading"
    assert "grading is open until" in alerts[0]["message"]

    other = _client(test_app)
    _login(other, "mgr_idle")
    assert other.get("/api/v1/notifications/alerts").json() == []


def test_scheduled_window_alerts_managers_with_the_opening_date(
    client: TestClient, db_session: Session, test_app: FastAPI
) -> None:
    mgr = _create_user(db_session, "mgr_sched", "Manager")
    _create_user(db_session, "payroll_j", "Payroll")
    emp = _employee(db_session, "E400", mgr)
    quarter = _current_quarter(db_session)
    start = business_today() + timedelta(days=3)
    payroll = _client(test_app)
    _login(payroll, "payroll_j")

    res = payroll.post(
        _open_url(quarter.id),
        json={"start_date": start.isoformat(), "end_date": (start + timedelta(days=9)).isoformat()},
    )
    assert res.status_code == 200
    assert res.json()["quarter"]["status"] == "Scheduled"

    _login(client, "mgr_sched")
    alerts = client.get("/api/v1/notifications/alerts").json()
    assert alerts[0]["window_status"] == "Scheduled"
    assert alerts[0]["is_urgent"] is False
    assert "grading opens on" in alerts[0]["message"]
    blocked = client.post("/api/v1/grading/save", json=_grade_payload(quarter.id, emp))
    assert blocked.status_code == 400
    assert "opens on" in blocked.json()["error"]["message"]


def test_reminders_cannot_be_sent_while_the_window_is_not_open(
    client: TestClient, db_session: Session
) -> None:
    mgr = _create_user(db_session, "mgr_rem", "Manager")
    _create_user(db_session, "payroll_k", "Payroll")
    _employee(db_session, "E500", mgr)
    quarter = _current_quarter(db_session)
    _login(client, "payroll_k")

    res = client.post("/api/v1/notifications/send-reminders", json={"quarter_id": quarter.id})

    assert res.status_code == 400
    assert "not open" in res.json()["error"]["message"]


# --- save validation ----------------------------------------------------------------------


def test_save_rejects_the_same_employee_twice(
    client: TestClient, db_session: Session, test_app: FastAPI
) -> None:
    mgr = _create_user(db_session, "mgr_dup", "Manager")
    _create_user(db_session, "payroll_l", "Payroll")
    emp = _employee(db_session, "E600", mgr)
    quarter = _current_quarter(db_session)
    payroll = _client(test_app)
    _login(payroll, "payroll_l")
    payroll.post(_open_url(quarter.id), json={})
    _login(client, "mgr_dup")

    res = client.post(
        "/api/v1/grading/save",
        json={
            "quarter_id": quarter.id,
            "status": "Draft",
            "items": [
                {"employee_id": emp.id, "grade": "Grade A"},
                {"employee_id": emp.id, "grade": "Grade B"},
            ],
        },
    )

    assert res.status_code == 400
    assert "only once" in res.json()["error"]["message"]


def test_save_rejects_inactive_employees(
    client: TestClient, db_session: Session, test_app: FastAPI
) -> None:
    mgr = _create_user(db_session, "mgr_inactive", "Manager")
    _create_user(db_session, "payroll_m", "Payroll")
    emp = _employee(db_session, "E700", mgr)
    emp.is_active = False
    db_session.commit()
    quarter = _current_quarter(db_session)
    payroll = _client(test_app)
    _login(payroll, "payroll_m")
    payroll.post(_open_url(quarter.id), json={})
    _login(client, "mgr_inactive")

    res = client.post("/api/v1/grading/save", json=_grade_payload(quarter.id, emp))

    assert res.status_code == 400
    assert "inactive" in res.json()["error"]["message"]


def test_changing_a_scheduled_window_keeps_its_start(
    client: TestClient, db_session: Session
) -> None:
    _create_user(db_session, "payroll_n", "Payroll")
    quarter = _current_quarter(db_session)
    _login(client, "payroll_n")
    start = business_today() + timedelta(days=5)
    client.post(
        _open_url(quarter.id),
        json={"start_date": start.isoformat(), "end_date": (start + timedelta(days=9)).isoformat()},
    )

    res = client.post(
        _open_url(quarter.id), json={"end_date": (start + timedelta(days=12)).isoformat()}
    )

    assert res.status_code == 200
    assert res.json()["quarter"]["grading_start_date"] == start.isoformat()
    assert res.json()["quarter"]["status"] == "Scheduled"


def test_window_cannot_start_more_than_a_year_ahead(
    client: TestClient, db_session: Session
) -> None:
    _create_user(db_session, "payroll_o", "Payroll")
    quarter = _current_quarter(db_session)
    _login(client, "payroll_o")
    start = business_today() + timedelta(days=400)

    res = client.post(
        _open_url(quarter.id),
        json={"start_date": start.isoformat(), "end_date": (start + timedelta(days=9)).isoformat()},
    )

    assert res.status_code == 400
    assert "a year ahead" in res.json()["error"]["message"]


# --- concurrency --------------------------------------------------------------------------


def test_seeding_survives_a_concurrent_request_creating_the_same_quarters(
    db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    real_commit = db_session.commit
    calls = {"n": 0}

    def commit_that_loses_the_race() -> None:
        calls["n"] += 1
        if calls["n"] == 1:
            raise IntegrityError("INSERT", {}, Exception("duplicate quarter"))
        real_commit()

    monkeypatch.setattr(db_session, "commit", commit_that_loses_the_race)

    ensure_default_quarters(db_session)  # must not raise

    ensure_default_quarters(db_session)  # the next call simply seeds
    assert db_session.scalar(select(Quarter).limit(1)) is not None
