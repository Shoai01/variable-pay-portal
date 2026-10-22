import io
from collections.abc import Generator
from datetime import date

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
def authenticated_client(test_app: FastAPI, db_session: Session) -> TestClient:
    user = User(
        username="hr_admin",
        full_name="HR Administrator",
        email="hr@example.com",
        role="Payroll",
        is_active=True,
    )
    db_session.add(user)
    db_session.flush()

    cred = UserCredential(
        user_id=user.id,
        password_hash=hash_password("Secret123!"),
    )
    db_session.add(cred)
    db_session.commit()

    client = TestClient(test_app)
    res = client.post(
        "/api/v1/auth/login",
        json={"username": "hr_admin", "password": "Secret123!"},
    )
    assert res.status_code == 200
    csrf_token = res.json()["csrf_token"]
    client.headers.update({"X-CSRF-Token": csrf_token})
    return client


def test_list_employees_empty(authenticated_client: TestClient) -> None:
    res = authenticated_client.get("/api/v1/employees")
    assert res.status_code == 200
    data = res.json()
    assert data["total"] == 0
    assert data["items"] == []
    assert data["summary"]["total"] == 0


def test_list_employees_with_data_and_search(
    authenticated_client: TestClient, db_session: Session
) -> None:
    emp1 = Employee(
        eid="AE001",
        employee_name="Alice Smith",
        joining_date=date(2024, 1, 15),
        is_active=True,
    )
    emp2 = Employee(
        eid="AE002",
        employee_name="Bob Jones",
        joining_date=date(2024, 3, 1),
        is_active=False,
        exit_date=date(2025, 1, 1),
    )
    db_session.add_all([emp1, emp2])
    db_session.commit()

    res = authenticated_client.get("/api/v1/employees")
    assert res.status_code == 200
    data = res.json()
    assert data["total"] == 2
    assert data["summary"]["active"] == 1
    assert data["summary"]["inactive"] == 1

    # Search by name
    res_search = authenticated_client.get("/api/v1/employees?search=Alice")
    assert res_search.status_code == 200
    assert res_search.json()["total"] == 1
    assert res_search.json()["items"][0]["eid"] == "AE001"

    # Search by EID
    res_eid = authenticated_client.get("/api/v1/employees?search=AE002")
    assert res_eid.status_code == 200
    assert res_eid.json()["total"] == 1
    assert res_eid.json()["items"][0]["employee_name"] == "Bob Jones"


def test_import_preview_csv(authenticated_client: TestClient) -> None:
    csv_content = (
        "EID,Employee Name,Joined on,Resigned on,Exit on,Manager\n"
        "AE101,John Doe,2025-01-10,,,hr_admin\n"
        "AE102,Jane Roe,invalid-date,,,manager1\n"
        ",Missing EID,2025-02-01,,,\n"
    )
    files = {"file": ("employees.csv", io.BytesIO(csv_content.encode("utf-8")), "text/csv")}
    res = authenticated_client.post("/api/v1/imports/preview", files=files)
    assert res.status_code == 200
    preview = res.json()
    assert preview["total_rows"] == 3
    assert preview["valid_rows"] == 1
    assert preview["invalid_rows"] == 2
    assert preview["rows"][0]["eid"] == "AE101"
    assert preview["rows"][0]["is_valid"] is True
    assert preview["rows"][1]["is_valid"] is False
    assert len(preview["rows"][1]["errors"]) > 0


def test_import_commit_creates_employees_and_audit(
    authenticated_client: TestClient, db_session: Session
) -> None:
    commit_payload = {
        "rows": [
            {
                "eid": "AE201",
                "employee_name": "Charlie Brown",
                "joining_date": "2024-05-01",
                "resignation_date": None,
                "exit_date": None,
                "manager": "hr_admin",
            },
            {
                "eid": "AE202",
                "employee_name": "Diana Prince",
                "joining_date": "2024-06-15",
                "resignation_date": None,
                "exit_date": None,
                "manager": None,
            },
        ]
    }
    res = authenticated_client.post("/api/v1/imports/commit", json=commit_payload)
    assert res.status_code == 200
    result = res.json()
    assert result["inserted_count"] == 2
    assert result["updated_count"] == 0

    # Verify employees in database
    list_res = authenticated_client.get("/api/v1/employees")
    assert list_res.status_code == 200
    assert list_res.json()["total"] == 2


def test_unauthenticated_request_rejected(test_app: FastAPI) -> None:
    client = TestClient(test_app)
    res = client.get("/api/v1/employees")
    assert res.status_code == 401
