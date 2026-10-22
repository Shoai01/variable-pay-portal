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


@pytest.fixture
def admin_client(test_app: FastAPI, db_session: Session) -> TestClient:
    admin = User(
        username="super_admin",
        full_name="Super Admin",
        email="super@example.com",
        role="Admin",
        is_active=True,
    )
    db_session.add(admin)
    db_session.flush()

    cred = UserCredential(
        user_id=admin.id,
        password_hash=hash_password("AdminPass123!"),
    )
    db_session.add(cred)
    db_session.commit()

    client = TestClient(test_app)
    res = client.post(
        "/api/v1/auth/login",
        json={"username": "super_admin", "password": "AdminPass123!"},
    )
    assert res.status_code == 200
    csrf_token = res.json()["csrf_token"]
    client.headers.update({"X-CSRF-Token": csrf_token})
    return client


@pytest.fixture
def manager_client(test_app: FastAPI, db_session: Session) -> TestClient:
    mgr = User(
        username="team_manager",
        full_name="Team Manager",
        email="mgr@example.com",
        role="Manager",
        is_active=True,
    )
    db_session.add(mgr)
    db_session.flush()

    cred = UserCredential(
        user_id=mgr.id,
        password_hash=hash_password("ManagerPass123!"),
    )
    db_session.add(cred)
    db_session.commit()

    client = TestClient(test_app)
    res = client.post(
        "/api/v1/auth/login",
        json={"username": "team_manager", "password": "ManagerPass123!"},
    )
    assert res.status_code == 200
    csrf_token = res.json()["csrf_token"]
    client.headers.update({"X-CSRF-Token": csrf_token})
    return client


def test_admin_can_list_users(admin_client: TestClient) -> None:
    res = admin_client.get("/api/v1/users")
    assert res.status_code == 200
    data = res.json()
    assert data["total"] >= 1
    assert data["summary"]["admins"] >= 1


def test_admin_can_create_user(admin_client: TestClient) -> None:
    payload = {
        "username": "new_payroll",
        "full_name": "New Payroll Specialist",
        "email": "payroll@example.com",
        "role": "Payroll",
        "password": "SecurePassword123!",
    }
    res = admin_client.post("/api/v1/users", json=payload)
    assert res.status_code == 201
    created = res.json()
    assert created["username"] == "new_payroll"
    assert created["role"] == "Payroll"
    assert "password" not in created


def test_duplicate_username_rejected(admin_client: TestClient) -> None:
    payload = {
        "username": "super_admin",
        "full_name": "Another Admin",
        "email": "another@example.com",
        "role": "Admin",
        "password": "SecurePassword123!",
    }
    res = admin_client.post("/api/v1/users", json=payload)
    assert res.status_code == 409


def test_manager_forbidden_from_managing_users(manager_client: TestClient) -> None:
    res = manager_client.get("/api/v1/users")
    assert res.status_code == 403


def test_admin_can_deactivate_other_user(admin_client: TestClient) -> None:
    create_res = admin_client.post(
        "/api/v1/users",
        json={
            "username": "temp_user",
            "full_name": "Temporary User",
            "email": "temp@example.com",
            "role": "Manager",
            "password": "Password123!",
        },
    )
    user_id = create_res.json()["id"]

    patch_res = admin_client.patch(f"/api/v1/users/{user_id}", json={"is_active": False})
    assert patch_res.status_code == 200
    assert patch_res.json()["is_active"] is False


def test_admin_cannot_deactivate_own_account(admin_client: TestClient, db_session: Session) -> None:
    admin_user = db_session.query(User).filter_by(username="super_admin").first()
    res = admin_client.patch(f"/api/v1/users/{admin_user.id}", json={"is_active": False})
    assert res.status_code == 400
    assert "cannot deactivate your own" in res.json()["error"]["message"]


def test_create_and_reset_with_arbitrary_short_password(
    admin_client: TestClient, test_app: FastAPI
) -> None:
    create_res = admin_client.post(
        "/api/v1/users",
        json={
            "username": "short_pass_user",
            "full_name": "Short Pass User",
            "email": "shortpass@example.com",
            "role": "Manager",
            "password": "123",
        },
    )
    assert create_res.status_code == 201
    user_id = create_res.json()["id"]

    anon_client = TestClient(test_app)
    login_res = anon_client.post(
        "/api/v1/auth/login", json={"username": "short_pass_user", "password": "123"}
    )
    assert login_res.status_code == 200

    reset_res = admin_client.post(
        f"/api/v1/users/{user_id}/reset-password",
        json={"new_password": "a"},
    )
    assert reset_res.status_code == 200

    old_login = anon_client.post(
        "/api/v1/auth/login", json={"username": "short_pass_user", "password": "123"}
    )
    assert old_login.status_code == 401

    new_login = anon_client.post(
        "/api/v1/auth/login", json={"username": "short_pass_user", "password": "a"}
    )
    assert new_login.status_code == 200
