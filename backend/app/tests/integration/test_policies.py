from collections.abc import Generator
from datetime import date
from decimal import Decimal

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.deps import get_db
from app.api.v1.policies import router
from app.core.config import get_settings
from app.core.security import hash_password
from app.db.base import Base
from app.db.models.auth import UserCredential
from app.db.models.policy import GradeRule, PolicyVersion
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


def test_policies_unauthenticated_returns_401(client: TestClient) -> None:
    res = client.get("/api/v1/policies")
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "unauthorized"


def test_policies_manager_forbidden_returns_403(
    client: TestClient, db_session: Session
) -> None:
    _create_user(db_session, "mgr_user", "Manager")
    _login(client, "mgr_user")

    res = client.get("/api/v1/policies")
    assert res.status_code == 403
    assert "restricted to the Payroll role" in res.json()["error"]["message"]


def test_get_active_policy_accessible_by_manager_and_payroll(
    client: TestClient, db_session: Session
) -> None:
    _create_user(db_session, "payroll_user", "Payroll")
    _create_user(db_session, "mgr_user", "Manager")

    # Payroll access
    _login(client, "payroll_user")
    res = client.get("/api/v1/policies/active")
    assert res.status_code == 200
    data = res.json()
    assert data["version"] == "FY27-V1.0"
    assert data["status"] == "Active"
    assert float(data["individual_weight_percentage"]) == 80.0
    assert float(data["company_weight_percentage"]) == 20.0
    assert len(data["grade_rules"]) >= 4

    # Manager access to view active policy
    _login(client, "mgr_user")
    res_mgr = client.get("/api/v1/policies/active")
    assert res_mgr.status_code == 200
    assert res_mgr.json()["version"] == "FY27-V1.0"


def test_create_policy_success_and_validation(
    client: TestClient, db_session: Session
) -> None:
    _create_user(db_session, "payroll_user", "Payroll")
    _login(client, "payroll_user")

    # Invalid weights: 70 + 20 = 90 != 100
    res_invalid = client.post(
        "/api/v1/policies",
        json={
            "version": "FY27-V2.0",
            "name": "Invalid Weight Policy",
            "effective_from": "2026-04-01",
            "individual_weight_percentage": "70.00",
            "company_weight_percentage": "20.00",
            "target_variable_percentage": "10.00",
        },
    )
    assert res_invalid.status_code == 422
    assert "must sum to exactly 100%" in res_invalid.text

    # Valid creation
    res_valid = client.post(
        "/api/v1/policies",
        json={
            "version": "FY27-V2.0",
            "name": "FY27 Revised Policy",
            "description": "Adjusted 85/15 weighting model",
            "effective_from": "2026-04-01",
            "individual_weight_percentage": "85.00",
            "company_weight_percentage": "15.00",
            "target_variable_percentage": "12.00",
            "proration_method": "calendar_days",
            "resigned_employee_eligible": False,
            "grade_rules": [
                {"grade": "Grade A", "payout_percentage": "110.00", "is_active": True},
                {"grade": "Grade B", "payout_percentage": "85.00", "is_active": True},
                {"grade": "Grade C", "payout_percentage": "60.00", "is_active": True},
                {"grade": "Grade D", "payout_percentage": "30.00", "is_active": True},
                {"grade": "Not Payable", "payout_percentage": "0.00", "is_active": True},
            ],
        },
    )
    assert res_valid.status_code == 201
    created = res_valid.json()
    assert created["version"] == "FY27-V2.0"
    assert created["status"] == "Draft"
    assert float(created["individual_weight_percentage"]) == 85.0
    assert float(created["company_weight_percentage"]) == 15.0
    assert len(created["grade_rules"]) == 5

    # Conflict on duplicate version code
    res_dup = client.post(
        "/api/v1/policies",
        json={
            "version": "FY27-V2.0",
            "name": "Duplicate Version",
            "effective_from": "2026-04-01",
            "individual_weight_percentage": "80.00",
            "company_weight_percentage": "20.00",
            "target_variable_percentage": "10.00",
        },
    )
    assert res_dup.status_code == 409


def test_update_and_activate_policy_lifecycle(
    client: TestClient, db_session: Session
) -> None:
    _create_user(db_session, "payroll_user", "Payroll")
    _login(client, "payroll_user")

    # Initial get ensures default active policy (FY27-V1.0) is present
    init_res = client.get("/api/v1/policies")
    assert init_res.status_code == 200
    assert any(p["version"] == "FY27-V1.0" for p in init_res.json()["items"])

    # Create draft policy
    res_create = client.post(
        "/api/v1/policies",
        json={
            "version": "FY27-V3.0",
            "name": "Draft Policy V3",
            "effective_from": "2026-04-01",
            "individual_weight_percentage": "80.00",
            "company_weight_percentage": "20.00",
            "target_variable_percentage": "10.00",
        },
    )
    policy_id = res_create.json()["id"]

    # Update draft policy
    res_update = client.put(
        "/api/v1/policies/{policy_id}".format(policy_id=policy_id),
        json={
            "name": "Updated Draft Policy V3.1",
            "target_variable_percentage": "15.00",
        },
    )
    assert res_update.status_code == 200
    assert res_update.json()["name"] == "Updated Draft Policy V3.1"
    assert float(res_update.json()["target_variable_percentage"]) == 15.0

    # Activate policy
    res_act = client.post(f"/api/v1/policies/{policy_id}/activate")
    assert res_act.status_code == 200
    assert res_act.json()["status"] == "Active"

    # Verify previously active policy is now Inactive
    list_res = client.get("/api/v1/policies")
    assert list_res.status_code == 200
    all_policies = list_res.json()["items"]
    v1 = next(p for p in all_policies if p["version"] == "FY27-V1.0")
    v3 = next(p for p in all_policies if p["version"] == "FY27-V3.0")
    assert v1["status"] == "Inactive"
    assert v3["status"] == "Active"

    # Cannot update an Active policy (must be Draft)
    res_err = client.put(
        f"/api/v1/policies/{policy_id}",
        json={"name": "Attempting to change active"},
    )
    assert res_err.status_code == 400
    assert "cannot be modified" in res_err.json()["error"]["message"]
