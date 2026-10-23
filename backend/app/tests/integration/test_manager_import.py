import io
from collections.abc import Generator
from datetime import date

import openpyxl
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
from app.db.models.auth import UserActionToken, UserCredential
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
def admin_client(test_app: FastAPI, db_session: Session) -> TestClient:
    admin = User(
        username="admin_user",
        full_name="Admin Person",
        email="admin@example.com",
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
        json={"username": "admin_user", "password": "AdminPass123!"},
    )
    assert res.status_code == 200
    csrf_token = res.json()["csrf_token"]
    client.headers.update({"X-CSRF-Token": csrf_token})
    return client


@pytest.fixture
def manager_client(test_app: FastAPI, db_session: Session) -> TestClient:
    mgr = User(
        username="existing_mgr",
        full_name="Existing Manager",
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
        json={"username": "existing_mgr", "password": "ManagerPass123!"},
    )
    assert res.status_code == 200
    csrf_token = res.json()["csrf_token"]
    client.headers.update({"X-CSRF-Token": csrf_token})
    return client


def _create_test_excel_bytes(rows: list[list[str]]) -> bytes:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Managers"
    for r in rows:
        ws.append(r)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def test_download_manager_template(admin_client: TestClient, manager_client: TestClient) -> None:
    # Manager cannot access template
    res = manager_client.get("/api/v1/users/import-managers/template")
    assert res.status_code == 403

    # Admin can download template
    res = admin_client.get("/api/v1/users/import-managers/template")
    assert res.status_code == 200
    sheet_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    assert sheet_type in res.headers["content-type"]
    wb = openpyxl.load_workbook(io.BytesIO(res.content))
    assert "Manager Template" in wb.sheetnames
    sheet = wb["Manager Template"]
    headers = [cell.value for cell in sheet[1]]
    assert "Full Name" in headers
    assert "Email" in headers
    wb.close()


def test_preview_manager_import(admin_client: TestClient, db_session: Session) -> None:
    excel_content = _create_test_excel_bytes(
        [
            ["Full Name", "Email", "Username", "Assigned Reports"],
            ["Alice Walker", "alice.w@example.com", "awalker", "EMP101, EMP102"],
            ["", "invalid-email-address", "", ""],  # Invalid row
            ["Duplicate Person", "alice.w@example.com", "awalker2", ""],  # Duplicate email
        ]
    )

    mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    files = {"file": ("managers.xlsx", excel_content, mime)}
    res = admin_client.post("/api/v1/users/import-managers/preview", files=files)
    assert res.status_code == 200
    data = res.json()
    assert data["total_rows"] == 3
    assert data["valid_rows"] == 1
    assert data["error_rows"] == 2
    assert data["rows"][0]["is_valid"] is True
    assert data["rows"][0]["full_name"] == "Alice Walker"
    assert data["rows"][0]["assigned_eids"] == ["EMP101", "EMP102"]
    assert data["rows"][1]["is_valid"] is False
    assert len(data["rows"][1]["errors"]) > 0


def test_commit_manager_bulk_import_and_link_employees(
    admin_client: TestClient, db_session: Session, test_app: FastAPI
) -> None:
    # Seed employees with no manager
    e1 = Employee(
        eid="EMP201",
        employee_name="Dev One",
        joining_date=date(2024, 1, 1),
        manager_id=None,
    )
    e2 = Employee(
        eid="EMP202",
        employee_name="Dev Two",
        joining_date=date(2024, 2, 1),
        manager_id=None,
    )
    db_session.add_all([e1, e2])
    db_session.commit()

    commit_payload = {
        "rows": [
            {
                "row_number": 2,
                "full_name": "Marcus Wright",
                "email": "marcus.wright@example.com",
                "username": "mwright",
                "eid": "MGR201",
                "assigned_eids": ["EMP201", "EMP202"],
                "is_valid": True,
                "errors": [],
                "action": "CREATE",
            }
        ]
    }

    res = admin_client.post("/api/v1/users/import-managers/commit", json=commit_payload)
    assert res.status_code == 200
    body = res.json()
    assert body["total_processed"] == 1
    assert body["created_count"] == 1
    assert body["linked_employees_total"] == 2
    assert len(body["managers"]) == 1

    mgr_info = body["managers"][0]
    assert mgr_info["full_name"] == "Marcus Wright"
    assert mgr_info["username"] == "mwright"
    assert len(mgr_info["temporary_password"]) >= 12
    assert "token=" in mgr_info["activation_link"]
    raw_token = mgr_info["activation_link"].split("token=")[1]

    # Verify database state
    db_user = db_session.scalar(select(User).where(User.email == "marcus.wright@example.com"))
    assert db_user is not None
    assert db_user.role == "Manager"

    # Verify employees were linked to the new manager
    db_session.refresh(e1)
    db_session.refresh(e2)
    assert e1.manager_id == db_user.id
    assert e2.manager_id == db_user.id

    # Verify action token exists
    action_token = db_session.scalar(
        select(UserActionToken).where(UserActionToken.user_id == db_user.id)
    )
    assert action_token is not None
    assert action_token.used_at is None

    # Test verify-reset-token
    anon_client = TestClient(test_app)
    verify_res = anon_client.get(f"/api/v1/auth/verify-reset-token?token={raw_token}")
    assert verify_res.status_code == 200
    verify_data = verify_res.json()
    assert verify_data["valid"] is True
    assert verify_data["full_name"] == "Marcus Wright"

    # Test resetting password using token
    reset_res = anon_client.post(
        "/api/v1/auth/reset-password",
        json={"token": raw_token, "new_password": "NewSecurePassword456!"},
    )
    assert reset_res.status_code == 200
    assert reset_res.json()["status"] == "ok"

    # Token cannot be reused
    second_reset = anon_client.post(
        "/api/v1/auth/reset-password",
        json={"token": raw_token, "new_password": "AnotherPassword789!"},
    )
    assert second_reset.status_code == 400

    # Manager can log in with new password
    login_res = anon_client.post(
        "/api/v1/auth/login",
        json={"username": "mwright", "password": "NewSecurePassword456!"},
    )
    assert login_res.status_code == 200
    assert login_res.json()["user"]["username"] == "mwright"
    assert login_res.json()["user"]["role"] == "Manager"


def test_export_credentials_workbook(admin_client: TestClient) -> None:
    req_body = {
        "managers": [
            {
                "id": 10,
                "full_name": "Sarah Connor",
                "email": "sarah@example.com",
                "username": "sconnor",
                "temporary_password": "TempPassword123!",
                "activation_link": "http://localhost:5173/reset-password?token=abc123xyz",
                "linked_employees_count": 3,
                "action_taken": "Account Created",
            }
        ]
    }
    res = admin_client.post("/api/v1/users/import-managers/export-credentials", json=req_body)
    assert res.status_code == 200
    sheet_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    assert sheet_type in res.headers["content-type"]
    wb = openpyxl.load_workbook(io.BytesIO(res.content))
    assert "Manager Credentials" in wb.sheetnames
    ws = wb["Manager Credentials"]
    assert ws.cell(row=2, column=1).value == "Sarah Connor"
    assert ws.cell(row=2, column=4).value == "TempPassword123!"
    wb.close()


def test_retroactive_employee_manager_linking(
    admin_client: TestClient, db_session: Session
) -> None:
    # 1. Employees exist before their manager is created
    # E1 has manager by full name
    e1 = Employee(
        eid="EMP901",
        employee_name="Subordinate One",
        joining_date=date(2024, 1, 1),
        raw_manager_name="Elena Fisher",
        manager_id=None,
    )
    # E2 has manager by email
    e2 = Employee(
        eid="EMP902",
        employee_name="Subordinate Two",
        joining_date=date(2024, 1, 1),
        raw_manager_name="elena.fisher@uncharted.com",
        manager_id=None,
    )
    # E3 has manager by username
    e3 = Employee(
        eid="EMP903",
        employee_name="Subordinate Three",
        joining_date=date(2024, 1, 1),
        raw_manager_name="efisher",
        manager_id=None,
    )
    db_session.add_all([e1, e2, e3])
    db_session.commit()

    # 2. Bulk import manager Elena Fisher (leaving assigned_eids empty!)
    commit_payload = {
        "rows": [
            {
                "row_number": 2,
                "full_name": "Elena Fisher",
                "email": "elena.fisher@uncharted.com",
                "username": "efisher",
                "eid": "MGR900",
                "assigned_eids": [],  # Empty! Should auto-match retroactively
                "is_valid": True,
                "errors": [],
                "action": "CREATE",
            }
        ]
    }

    res = admin_client.post("/api/v1/users/import-managers/commit", json=commit_payload)
    assert res.status_code == 200
    body = res.json()
    assert body["created_count"] == 1
    # All 3 unassigned employees should have been retroactively linked!
    assert body["linked_employees_total"] == 3

    mgr = db_session.scalar(select(User).where(User.username == "efisher"))
    assert mgr is not None

    db_session.refresh(e1)
    db_session.refresh(e2)
    db_session.refresh(e3)
    assert e1.manager_id == mgr.id
    assert e2.manager_id == mgr.id
    assert e3.manager_id == mgr.id
