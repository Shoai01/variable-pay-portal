from collections.abc import Generator
from decimal import Decimal

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.deps import get_db
from app.api.v1.company_performance import router
from app.core.config import get_settings
from app.core.security import hash_password
from app.db.base import Base
from app.db.models.audit_log import AuditLog
from app.db.models.auth import UserCredential
from app.db.models.quarter import Quarter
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
    app.include_router(router, prefix=settings.api_prefix)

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


def test_company_performance_unauthenticated_returns_401(client: TestClient) -> None:
    res = client.get("/api/v1/company-performance")
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "unauthorized"


def test_company_performance_manager_forbidden_returns_403(
    client: TestClient, db_session: Session
) -> None:
    _create_user(db_session, "test_manager", "Manager")
    _login(client, "test_manager")

    res = client.get("/api/v1/company-performance")
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "forbidden"


def test_company_performance_list_auto_seeds_baseline(
    client: TestClient, db_session: Session
) -> None:
    _create_user(db_session, "payroll_officer", "Payroll")
    _login(client, "payroll_officer")

    res = client.get("/api/v1/company-performance")
    assert res.status_code == 200
    data = res.json()

    assert "items" in data
    assert "summary" in data
    assert len(data["items"]) >= 2
    assert data["summary"]["total_entries"] >= 2
    assert Decimal(str(data["summary"]["average_performance"])) > 0


def test_company_performance_create_success(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "admin_user", "Payroll")
    _login(client, "admin_user")

    # Initial get ensures quarters exist
    list_res = client.get("/api/v1/company-performance")
    assert list_res.status_code == 200

    q3 = db_session.scalar(
        select(Quarter).where(Quarter.financial_year == "FY27", Quarter.quarter == "Q3")
    )
    assert q3 is not None

    payload = {
        "quarter_id": q3.id,
        "performance_percentage": "105.50",
        "effective_date": "2026-12-31",
        "remarks": "Q3 milestone achieved above expectations",
    }

    create_res = client.post("/api/v1/company-performance", json=payload)
    assert create_res.status_code == 201
    body = create_res.json()
    assert body["quarter_id"] == q3.id
    assert body["financial_year"] == "FY27"
    assert body["quarter"] == "Q3"
    assert Decimal(body["performance_percentage"]) == Decimal("105.50")
    assert body["remarks"] == payload["remarks"]


def test_company_performance_create_duplicate_rejected(
    client: TestClient, db_session: Session
) -> None:
    _create_user(db_session, "payroll_officer", "Payroll")
    _login(client, "payroll_officer")

    list_res = client.get("/api/v1/company-performance")
    first_item = list_res.json()["items"][0]

    duplicate_payload = {
        "quarter_id": first_item["quarter_id"],
        "performance_percentage": "99.00",
        "effective_date": first_item["effective_date"],
        "remarks": "Duplicate entry attempt",
    }

    res = client.post("/api/v1/company-performance", json=duplicate_payload)
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "conflict"


def test_company_performance_negative_percentage_rejected(
    client: TestClient, db_session: Session
) -> None:
    _create_user(db_session, "admin_user", "Payroll")
    _login(client, "admin_user")

    client.get("/api/v1/company-performance")
    q4 = db_session.scalar(
        select(Quarter).where(Quarter.financial_year == "FY27", Quarter.quarter == "Q4")
    )
    assert q4 is not None

    invalid_payload = {
        "quarter_id": q4.id,
        "performance_percentage": "-5.00",
        "effective_date": "2027-03-31",
    }
    res = client.post("/api/v1/company-performance", json=invalid_payload)
    assert res.status_code == 422


def test_company_performance_update_success(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "payroll_officer", "Payroll")
    _login(client, "payroll_officer")

    list_res = client.get("/api/v1/company-performance")
    target = list_res.json()["items"][0]

    update_payload = {
        "performance_percentage": "112.75",
        "remarks": "Audited and adjusted final achievement percentage",
    }

    put_res = client.put(f"/api/v1/company-performance/{target['id']}", json=update_payload)
    assert put_res.status_code == 200
    updated = put_res.json()
    assert Decimal(updated["performance_percentage"]) == Decimal("112.75")
    assert updated["remarks"] == update_payload["remarks"]


def test_company_performance_delete_and_audit_trail(
    client: TestClient, db_session: Session
) -> None:
    _create_user(db_session, "audit_admin", "Payroll")
    _login(client, "audit_admin")

    client.get("/api/v1/company-performance")
    q4 = db_session.scalar(
        select(Quarter).where(Quarter.financial_year == "FY27", Quarter.quarter == "Q4")
    )
    assert q4 is not None

    create_res = client.post(
        "/api/v1/company-performance",
        json={
            "quarter_id": q4.id,
            "performance_percentage": "95.00",
            "effective_date": "2027-03-31",
            "remarks": "To be deleted in test",
        },
    )
    rec_id = create_res.json()["id"]

    del_res = client.delete(f"/api/v1/company-performance/{rec_id}")
    assert del_res.status_code == 204

    # Verify audit logs created
    audit_actions = [
        a.action
        for a in db_session.scalars(
            select(AuditLog).where(AuditLog.entity_type == "CompanyPerformance")
        ).all()
    ]
    assert "company_performance_created" in audit_actions
    assert "company_performance_deleted" in audit_actions
