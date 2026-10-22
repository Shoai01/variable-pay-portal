from collections.abc import Generator
from datetime import date, timedelta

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
from app.db.models.employee import Employee
from app.db.models.grade import QuarterlyGrade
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
        full_name=username.title(),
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


def test_dashboard_unauthenticated_returns_401(client: TestClient) -> None:
    res = client.get("/api/v1/dashboard/summary")
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "unauthorized"


def test_dashboard_empty_state_for_admin(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "admin_user", "Admin")
    login = client.post(
        "/api/v1/auth/login",
        json={"username": "admin_user", "password": "Password123!"},
    )
    client.cookies.set("vp_session", login.cookies.get("vp_session"))

    res = client.get("/api/v1/dashboard/summary")
    assert res.status_code == 200
    data = res.json()
    assert data["role"] == "Admin"
    assert data["total_employees"] == 0
    assert data["active_quarter"] is None
    assert data["graded_count"] == 0
    assert data["pending_grade_count"] == 0


def test_dashboard_manager_scoping_and_active_quarter(
    client: TestClient, db_session: Session
) -> None:
    mgr1 = _create_user(db_session, "manager1", "Manager")
    mgr2 = _create_user(db_session, "manager2", "Manager")

    # Seed Quarter with active grading window
    today = date.today()
    quarter = Quarter(
        financial_year="FY27",
        quarter="Q1",
        start_date=today - timedelta(days=90),
        end_date=today - timedelta(days=1),
        grading_start_date=today - timedelta(days=5),
        grading_end_date=today + timedelta(days=15),
        is_active=True,
    )
    db_session.add(quarter)
    db_session.flush()

    # Assign 2 employees to mgr1 and 3 to mgr2
    e1 = Employee(
        eid="E001",
        employee_name="Alice",
        joining_date=today - timedelta(days=100),
        manager_id=mgr1.id,
    )
    e2 = Employee(
        eid="E002",
        employee_name="Bob",
        joining_date=today - timedelta(days=100),
        manager_id=mgr1.id,
    )
    e3 = Employee(
        eid="E003",
        employee_name="Charlie",
        joining_date=today - timedelta(days=100),
        manager_id=mgr2.id,
    )
    db_session.add_all([e1, e2, e3])
    db_session.flush()

    # Submit grade for Alice (mgr1)
    grade = QuarterlyGrade(
        employee_id=e1.id,
        quarter_id=quarter.id,
        grade="A",
        graded_by=mgr1.id,
        status="Submitted",
    )
    db_session.add(grade)
    db_session.commit()

    # Log in as mgr1
    login = client.post(
        "/api/v1/auth/login",
        json={"username": "manager1", "password": "Password123!"},
    )
    client.cookies.set("vp_session", login.cookies.get("vp_session"))

    res = client.get("/api/v1/dashboard/summary")
    assert res.status_code == 200
    data = res.json()
    assert data["role"] == "Manager"
    assert data["total_employees"] == 2  # Only mgr1's employees
    assert data["graded_count"] == 1
    assert data["pending_grade_count"] == 1
    assert data["active_quarter"] is not None
    assert data["active_quarter"]["is_grading_open"] is True
    assert data["active_quarter"]["days_remaining"] == 15
