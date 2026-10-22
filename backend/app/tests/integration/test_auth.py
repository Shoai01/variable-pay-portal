from collections.abc import Generator
from datetime import UTC, datetime, timedelta

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.deps import get_db
from app.api.v1.auth import require_permission
from app.core.config import get_settings
from app.core.security import hash_password
from app.db.base import Base
from app.db.models.auth import AuthSession, UserCredential
from app.db.models.user import User
from app.main import create_app
from app.services.auth_service import seed_initial_admin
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
    settings = make_settings(
        allowed_origins="http://localhost:5173",
        login_max_failures_per_user=3,
        session_idle_minutes=15,
        session_absolute_hours=2,
    )
    app = create_app(settings)

    # Protected test route for permission verification
    @app.get("/api/v1/protected", dependencies=[Depends(require_permission("employees.read"))])
    def protected() -> dict[str, str]:
        return {"status": "allowed"}

    def _override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    app.dependency_overrides[get_settings] = lambda: settings
    return app


@pytest.fixture
def client(test_app: FastAPI) -> TestClient:
    return TestClient(test_app, raise_server_exceptions=False)


def _create_user(db: Session, username: str = "alice", active: bool = True) -> User:
    user = User(
        username=username,
        full_name=username.title(),
        email=f"{username}@example.com",
        role="Admin",
        is_active=active,
    )
    db.add(user)
    db.flush()
    db.add(UserCredential(user_id=user.id, password_hash=hash_password("ValidPassword123!")))
    db.commit()
    db.refresh(user)
    return user


def test_login_success(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "alice")
    res = client.post(
        "/api/v1/auth/login",
        json={"username": "alice", "password": "ValidPassword123!"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["user"]["username"] == "alice"
    assert "csrf_token" in data
    assert "vp_session" in res.cookies


def test_login_failure_invalid_password(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "alice")
    res = client.post(
        "/api/v1/auth/login",
        json={"username": "alice", "password": "WrongPassword!"},
    )
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "unauthorized"


def test_login_failure_unknown_user(client: TestClient) -> None:
    res = client.post(
        "/api/v1/auth/login",
        json={"username": "nonexistent", "password": "WrongPassword!"},
    )
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "unauthorized"


def test_login_throttling_locks_user(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "target_user")
    for _ in range(3):
        client.post("/api/v1/auth/login", json={"username": "target_user", "password": "wrong"})

    res = client.post(
        "/api/v1/auth/login",
        json={"username": "target_user", "password": "ValidPassword123!"},
    )
    assert res.status_code == 429
    assert res.json()["error"]["code"] == "rate_limited"


def test_session_lifecycle_and_csrf_logout(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "bob")
    login_res = client.post(
        "/api/v1/auth/login",
        json={"username": "bob", "password": "ValidPassword123!"},
    )
    cookie_val = login_res.cookies.get("vp_session")
    csrf_token = login_res.json()["csrf_token"]

    # 1. Unauthenticated session check fails
    anon_client = TestClient(client.app, raise_server_exceptions=False)
    assert anon_client.get("/api/v1/auth/session").status_code == 401

    # 2. Authenticated session check succeeds
    client.cookies.set("vp_session", cookie_val)
    session_res = client.get("/api/v1/auth/session")
    assert session_res.status_code == 200
    assert session_res.json()["user"]["username"] == "bob"

    # 3. Logout without CSRF is rejected
    assert client.post("/api/v1/auth/logout").status_code == 403

    # 4. Logout with valid CSRF succeeds
    logout_res = client.post("/api/v1/auth/logout", headers={"X-CSRF-Token": csrf_token})
    assert logout_res.status_code == 200

    # 5. Session is now revoked
    assert client.get("/api/v1/auth/session").status_code == 401


def test_expired_session_is_rejected(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "charlie")
    login_res = client.post(
        "/api/v1/auth/login",
        json={"username": "charlie", "password": "ValidPassword123!"},
    )
    client.cookies.set("vp_session", login_res.cookies.get("vp_session"))

    # Force session expiry
    session = db_session.query(AuthSession).first()
    assert session is not None
    session.idle_expires_at = datetime.now(UTC) - timedelta(minutes=1)
    db_session.commit()

    assert client.get("/api/v1/auth/session").status_code == 401


def test_permission_denied_by_default(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "dan")
    login_res = client.post(
        "/api/v1/auth/login",
        json={"username": "dan", "password": "ValidPassword123!"},
    )
    client.cookies.set("vp_session", login_res.cookies.get("vp_session"))

    res = client.get("/api/v1/protected")
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "forbidden"


def test_seed_initial_admin_creates_and_skips_when_exists(db_session: Session) -> None:
    settings = make_settings(
        seed_admin_username="seedadmin",
        seed_admin_email="seedadmin@example.test",
        seed_admin_password="SeedAdminPass123!",
        seed_admin_name="Seed Admin",
    )
    user = seed_initial_admin(db_session, settings)
    assert user is not None
    assert user.username == "seedadmin"
    assert user.role == "Admin"

    # Second run skips because Admin already exists
    assert seed_initial_admin(db_session, settings) is None
