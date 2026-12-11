"""Role boundaries for the grading release."""

from collections.abc import Generator

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.deps import get_db
from app.core.config import get_settings
from app.core.security import hash_password
from app.db.base import Base
from app.db.models.auth import UserCredential
from app.db.models.user import User
from app.main import create_app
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
    return user


def _login(client: TestClient, username: str) -> None:
    res = client.post("/api/v1/auth/login", json={"username": username, "password": "Password123!"})
    assert res.status_code == 200
    client.headers.update({"X-CSRF-Token": res.json()["csrf_token"]})


PAYROLL_ONLY_REQUESTS = [
    ("get", "/api/v1/employees", None),
    ("get", "/api/v1/grading/quarters", None),
    ("get", "/api/v1/grading/sheet", None),
    ("get", "/api/v1/dashboard/summary", None),
    ("get", "/api/v1/notifications/pending-managers", None),
    ("get", "/api/v1/reports/managers?quarter_id=1", None),
    ("get", "/api/v1/reports/grades/export?quarter_id=1", None),
    ("post", "/api/v1/notifications/send-reminders", {}),
    ("post", "/api/v1/grading/quarters/1/window/open", {}),
    ("post", "/api/v1/grading/quarters/1/window/close", None),
    ("post", "/api/v1/grading/save", {"quarter_id": 1, "status": "Draft", "items": []}),
]

ACCOUNT_REQUESTS = [
    ("get", "/api/v1/users", None),
    ("get", "/api/v1/users/import-managers/template", None),
]


def _call(client: TestClient, method: str, url: str, body: dict | None) -> int:
    if method == "get":
        return client.get(url).status_code
    return client.post(url, json=body).status_code


@pytest.mark.parametrize(("method", "url", "body"), PAYROLL_ONLY_REQUESTS)
def test_admin_cannot_reach_payroll_or_grading_endpoints(
    client: TestClient, db_session: Session, method: str, url: str, body: dict | None
) -> None:
    _create_user(db_session, "only_admin", "Admin")
    _login(client, "only_admin")

    assert _call(client, method, url, body) == 403


def test_admin_receives_no_grading_alerts(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "alert_admin", "Admin")
    _login(client, "alert_admin")

    res = client.get("/api/v1/notifications/alerts")

    assert res.status_code == 200
    assert res.json() == []


def test_admin_can_manage_accounts(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "acct_admin", "Admin")
    _login(client, "acct_admin")

    for method, url, body in ACCOUNT_REQUESTS:
        assert _call(client, method, url, body) == 200


@pytest.mark.parametrize(("method", "url", "body"), ACCOUNT_REQUESTS)
def test_payroll_and_managers_cannot_manage_accounts(
    client: TestClient, db_session: Session, method: str, url: str, body: dict | None
) -> None:
    _create_user(db_session, "pay_user", "Payroll")
    _create_user(db_session, "mgr_user", "Manager")

    for username in ("pay_user", "mgr_user"):
        other = _client(client.app)
        _login(other, username)
        assert _call(other, method, url, body) == 403


def test_payroll_can_use_its_endpoints(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "full_payroll", "Payroll")
    _login(client, "full_payroll")

    for url in (
        "/api/v1/employees",
        "/api/v1/grading/quarters",
        "/api/v1/grading/sheet",
        "/api/v1/dashboard/summary",
        "/api/v1/notifications/pending-managers",
    ):
        assert client.get(url).status_code == 200, url

    assert "active_policy_version" not in client.get("/api/v1/dashboard/summary").json()


def test_retired_routes_are_unavailable_to_payroll(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "grading_payroll", "Payroll")
    _login(client, "grading_payroll")

    for method, url in (
        ("get", "/salary-history"),
        ("get", "/salary-history/template"),
        ("post", "/salary-history/import/commit"),
        ("get", "/company-performance"),
        ("post", "/company-performance"),
        ("get", "/policies/active"),
        ("post", "/policies/1/activate"),
        ("get", "/calculations/preview"),
        ("post", "/calculations/run"),
        ("get", "/reports/payouts"),
        ("get", "/reports/payouts/export/excel"),
        ("get", "/reports/payouts/export/csv"),
        ("get", "/reports/audit"),
        ("get", "/reports/audit/export/csv"),
    ):
        assert _call(client, method, f"/api/v1{url}", None) == 404, (method, url)
