from collections.abc import Generator
from datetime import UTC, datetime, timedelta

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
from app.db.models.grade import QuarterlyGradeHistory
from app.db.models.quarter import Quarter
from app.db.models.user import User
from app.main import create_app
from app.services.quarter_service import business_today
from app.tests.conftest import make_settings
from app.tests.helpers import open_current_window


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


def test_grading_unauthenticated_returns_401(client: TestClient) -> None:
    res = client.get("/api/v1/grading/quarters")
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "unauthorized"


def test_list_quarters_auto_seeds_defaults(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "manager_test", "Manager")
    _login(client, "manager_test")

    res = client.get("/api/v1/grading/quarters")
    assert res.status_code == 200
    quarters = res.json()
    assert len(quarters) >= 4
    # Check that FY27 quarters are present
    fy27_quarters = [q for q in quarters if q["financial_year"] == "FY27"]
    assert len(fy27_quarters) == 4


def test_grading_sheet_manager_scoping(client: TestClient, db_session: Session) -> None:
    mgr1 = _create_user(db_session, "mgr_alpha", "Manager")
    mgr2 = _create_user(db_session, "mgr_beta", "Manager")
    _create_user(db_session, "admin_user", "Admin")
    _create_user(db_session, "payroll_user", "Payroll")

    # Add employees for mgr1 and mgr2
    today = business_today()
    e1 = Employee(
        eid="EMP01",
        employee_name="Alice",
        joining_date=today - timedelta(days=60),
        manager_id=mgr1.id,
    )
    e2 = Employee(
        eid="EMP02",
        employee_name="Bob",
        joining_date=today - timedelta(days=60),
        manager_id=mgr1.id,
    )
    e3 = Employee(
        eid="EMP03",
        employee_name="Charlie",
        joining_date=today - timedelta(days=60),
        manager_id=mgr2.id,
    )
    db_session.add_all([e1, e2, e3])
    db_session.commit()

    # Login as mgr1: should only see EMP01 and EMP02
    _login(client, "mgr_alpha")
    res = client.get("/api/v1/grading/sheet")
    assert res.status_code == 200
    data = res.json()
    eids = [emp["eid"] for emp in data["employees"]]
    assert eids == ["EMP01", "EMP02"]
    assert data["stats"]["total_employees"] == 2

    # Payroll can see everyone, read-only
    client_payroll = TestClient(client.app, raise_server_exceptions=False)
    _login(client_payroll, "payroll_user")
    res_payroll = client_payroll.get("/api/v1/grading/sheet")
    assert res_payroll.status_code == 200
    assert res_payroll.json()["can_submit"] is False
    payroll_eids = [emp["eid"] for emp in res_payroll.json()["employees"]]
    assert "EMP01" in payroll_eids and "EMP02" in payroll_eids and "EMP03" in payroll_eids

    # Admin manages accounts only: no grading data at all
    client_admin = TestClient(client.app, raise_server_exceptions=False)
    _login(client_admin, "admin_user")
    assert client_admin.get("/api/v1/grading/sheet").status_code == 403
    assert client_admin.get("/api/v1/grading/quarters").status_code == 403


def test_manager_save_grades_draft_and_submitted(client: TestClient, db_session: Session) -> None:
    mgr = _create_user(db_session, "mgr_gamma", "Manager")
    today = business_today()
    e1 = Employee(
        eid="EMP10",
        employee_name="David",
        joining_date=today - timedelta(days=90),
        manager_id=mgr.id,
    )
    e2 = Employee(
        eid="EMP11", employee_name="Eva", joining_date=today - timedelta(days=90), manager_id=mgr.id
    )
    db_session.add_all([e1, e2])
    db_session.commit()

    _login(client, "mgr_gamma")
    open_current_window(db_session)
    quarters_res = client.get("/api/v1/grading/quarters")
    quarters = quarters_res.json()
    open_q = next(q for q in quarters if q["is_window_open"])

    # 1. Save as Draft
    save_draft_payload = {
        "quarter_id": open_q["id"],
        "status": "Draft",
        "items": [
            {"employee_id": e1.id, "grade": "Grade A"},
            {"employee_id": e2.id, "grade": "Grade B"},
        ],
    }
    draft_res = client.post("/api/v1/grading/save", json=save_draft_payload)
    assert draft_res.status_code == 200
    assert draft_res.json()["status"] == "Draft"
    assert draft_res.json()["saved_count"] == 2

    # Check grading sheet reflects Draft
    sheet_res = client.get(f"/api/v1/grading/sheet?quarter_id={open_q['id']}")
    sheet = sheet_res.json()
    assert sheet["stats"]["draft_count"] == 2
    assert sheet["stats"]["submitted_count"] == 0

    # 2. Submit Grades
    submit_payload = {
        "quarter_id": open_q["id"],
        "status": "Submitted",
        "items": [
            {"employee_id": e1.id, "grade": "Grade A"},
            {"employee_id": e2.id, "grade": "Grade C"},
        ],
    }
    submit_res = client.post("/api/v1/grading/save", json=submit_payload)
    assert submit_res.status_code == 200
    assert submit_res.json()["status"] == "Submitted"

    # Check grading sheet reflects Submitted
    sheet_after = client.get(f"/api/v1/grading/sheet?quarter_id={open_q['id']}").json()
    assert sheet_after["stats"]["submitted_count"] == 2
    assert sheet_after["stats"]["draft_count"] == 0

    # Verify QuarterlyGradeHistory exists
    histories = db_session.query(QuarterlyGradeHistory).all()
    assert len(histories) >= 4  # 2 for draft + 2 for submit


def test_not_payable_requires_reason(client: TestClient, db_session: Session) -> None:
    mgr = _create_user(db_session, "mgr_delta", "Manager")
    today = business_today()
    e = Employee(
        eid="EMP20",
        employee_name="Frank",
        joining_date=today - timedelta(days=90),
        manager_id=mgr.id,
    )
    db_session.add(e)
    db_session.commit()

    _login(client, "mgr_delta")
    open_current_window(db_session)
    quarters = client.get("/api/v1/grading/quarters").json()
    open_q = next(q for q in quarters if q["is_window_open"])

    # 1. Attempt Not Payable with empty reason -> Should FAIL with 400
    fail_payload = {
        "quarter_id": open_q["id"],
        "status": "Submitted",
        "items": [{"employee_id": e.id, "grade": "Not Payable", "not_payable_reason": ""}],
    }
    fail_res = client.post("/api/v1/grading/save", json=fail_payload)
    assert fail_res.status_code == 400
    assert "non-empty justification reason is required" in fail_res.json()["error"]["message"]

    # 2. Provide valid reason -> Should SUCCEED
    success_payload = {
        "quarter_id": open_q["id"],
        "status": "Submitted",
        "items": [
            {
                "employee_id": e.id,
                "grade": "Not Payable",
                "not_payable_reason": "Performance improvement plan active during the quarter.",
            }
        ],
    }
    success_res = client.post("/api/v1/grading/save", json=success_payload)
    assert success_res.status_code == 200
    assert success_res.json()["saved_count"] == 1


def test_manager_cross_tenant_denial(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "mgr_e1", "Manager")
    mgr2 = _create_user(db_session, "mgr_e2", "Manager")
    today = business_today()
    e_other = Employee(
        eid="EMP99",
        employee_name="Other Team",
        joining_date=today - timedelta(days=90),
        manager_id=mgr2.id,
    )
    db_session.add(e_other)
    db_session.commit()

    # Login as mgr1 and attempt to grade mgr2's direct report
    _login(client, "mgr_e1")
    open_current_window(db_session)
    quarters = client.get("/api/v1/grading/quarters").json()
    open_q = next(q for q in quarters if q["is_window_open"])

    payload = {
        "quarter_id": open_q["id"],
        "status": "Draft",
        "items": [{"employee_id": e_other.id, "grade": "Grade A"}],
    }
    res = client.post("/api/v1/grading/save", json=payload)
    assert res.status_code == 403
    assert "not authorized to grade" in res.json()["error"]["message"]


def test_grading_window_closed_denial(client: TestClient, db_session: Session) -> None:
    mgr = _create_user(db_session, "mgr_closed", "Manager")
    today = business_today()
    closed_q = Quarter(
        financial_year="FY26",
        quarter="Q1",
        start_date=today - timedelta(days=200),
        end_date=today - timedelta(days=110),
        grading_start_date=today - timedelta(days=109),
        grading_end_date=today - timedelta(days=89),  # Ended in the past
        window_opened_at=datetime.now(UTC),
    )
    e = Employee(
        eid="EMP50",
        employee_name="Grace",
        joining_date=today - timedelta(days=150),
        manager_id=mgr.id,
    )
    db_session.add_all([closed_q, e])
    db_session.commit()

    _login(client, "mgr_closed")
    payload = {
        "quarter_id": closed_q.id,
        "status": "Submitted",
        "items": [{"employee_id": e.id, "grade": "Grade B"}],
    }
    res = client.post("/api/v1/grading/save", json=payload)
    assert res.status_code == 400
    assert "grading window" in res.json()["error"]["message"]
    assert "closed" in res.json()["error"]["message"]


def test_invalid_grade_denial(client: TestClient, db_session: Session) -> None:
    mgr = _create_user(db_session, "mgr_inv", "Manager")
    today = business_today()
    e = Employee(
        eid="EMP60",
        employee_name="Hank",
        joining_date=today - timedelta(days=90),
        manager_id=mgr.id,
    )
    db_session.add(e)
    db_session.commit()

    _login(client, "mgr_inv")
    open_current_window(db_session)
    quarters = client.get("/api/v1/grading/quarters").json()
    open_q = next(q for q in quarters if q["is_window_open"])

    # Attempt to submit unapproved "Grade D"
    payload = {
        "quarter_id": open_q["id"],
        "status": "Draft",
        "items": [{"employee_id": e.id, "grade": "Grade D"}],
    }
    res = client.post("/api/v1/grading/save", json=payload)
    # Pydantic or service will reject with 422 or 400
    assert res.status_code in (400, 422)


def test_manager_cannot_modify_submitted_grade(client: TestClient, db_session: Session) -> None:
    mgr = _create_user(db_session, "mgr_locked", "Manager")
    _create_user(db_session, "admin_override", "Admin")
    _create_user(db_session, "payroll_override", "Payroll")
    today = business_today()
    e1 = Employee(
        eid="EMP70",
        employee_name="Ian",
        joining_date=today - timedelta(days=90),
        manager_id=mgr.id,
    )
    e2 = Employee(
        eid="EMP71",
        employee_name="Julia",
        joining_date=today - timedelta(days=90),
        manager_id=mgr.id,
    )
    db_session.add_all([e1, e2])
    db_session.commit()

    _login(client, "mgr_locked")
    open_current_window(db_session)
    quarters = client.get("/api/v1/grading/quarters").json()
    open_q = next(q for q in quarters if q["is_window_open"])

    # 1. Manager submits grade for Ian (Grade A)
    submit_res = client.post(
        "/api/v1/grading/save",
        json={
            "quarter_id": open_q["id"],
            "status": "Submitted",
            "items": [{"employee_id": e1.id, "grade": "Grade A"}],
        },
    )
    assert submit_res.status_code == 200
    assert submit_res.json()["saved_count"] == 1

    # 2. Manager attempts to change Ian's grade to Grade B -> Rejected with 400
    change_res = client.post(
        "/api/v1/grading/save",
        json={
            "quarter_id": open_q["id"],
            "status": "Submitted",
            "items": [{"employee_id": e1.id, "grade": "Grade B"}],
        },
    )
    assert change_res.status_code == 400
    assert "already been submitted and cannot be modified" in change_res.json()["error"]["message"]

    # 3. Manager attempts to revert Ian's grade back to Draft -> Rejected with 400
    revert_res = client.post(
        "/api/v1/grading/save",
        json={
            "quarter_id": open_q["id"],
            "status": "Draft",
            "items": [{"employee_id": e1.id, "grade": "Grade A"}],
        },
    )
    assert revert_res.status_code == 400
    assert "already been submitted and cannot be modified" in revert_res.json()["error"]["message"]

    # 4. Manager submits Julia (Grade C) alongside unchanged Ian (Grade A)
    # Ian is skipped (already submitted), Julia is saved
    batch_res = client.post(
        "/api/v1/grading/save",
        json={
            "quarter_id": open_q["id"],
            "status": "Submitted",
            "items": [
                {"employee_id": e1.id, "grade": "Grade A"},
                {"employee_id": e2.id, "grade": "Grade C"},
            ],
        },
    )
    assert batch_res.status_code == 200
    assert batch_res.json()["saved_count"] == 1

    # 5. Re-submitting unchanged items returns saved_count 0
    resubmit_res = client.post(
        "/api/v1/grading/save",
        json={
            "quarter_id": open_q["id"],
            "status": "Submitted",
            "items": [
                {"employee_id": e1.id, "grade": "Grade A"},
                {"employee_id": e2.id, "grade": "Grade C"},
            ],
        },
    )
    assert resubmit_res.status_code == 200
    assert resubmit_res.json()["saved_count"] == 0

    # 6. Neither Admin nor Payroll can grade or override a submitted grade
    for username in ("admin_override", "payroll_override"):
        other = TestClient(client.app, raise_server_exceptions=False)
        _login(other, username)
        res = other.post(
            "/api/v1/grading/save",
            json={
                "quarter_id": open_q["id"],
                "status": "Submitted",
                "items": [{"employee_id": e1.id, "grade": "Grade B"}],
            },
        )
        assert res.status_code == 403
