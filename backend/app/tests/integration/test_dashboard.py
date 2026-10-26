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
from app.db.models.grade import QuarterlyGrade
from app.db.models.quarter import Quarter
from app.db.models.user import User
from app.main import create_app
from app.services.quarter_service import business_today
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


def test_admin_has_no_grading_dashboard(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "admin_user", "Admin")
    _login(client, "admin_user")

    assert client.get("/api/v1/dashboard/summary").status_code == 403
    assert client.get("/api/v1/dashboard/managers/1/drilldown").status_code == 403


def test_dashboard_empty_state_for_payroll(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "payroll_user", "Payroll")
    login = client.post(
        "/api/v1/auth/login",
        json={"username": "payroll_user", "password": "Password123!"},
    )
    client.cookies.set("vp_session", login.cookies.get("vp_session"))

    res = client.get("/api/v1/dashboard/summary")
    assert res.status_code == 200
    data = res.json()
    assert data["role"] == "Payroll"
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
    today = business_today()
    quarter = Quarter(
        financial_year="FY27",
        quarter="Q1",
        start_date=today - timedelta(days=90),
        end_date=today - timedelta(days=1),
        grading_start_date=today - timedelta(days=5),
        grading_end_date=today + timedelta(days=15),
        window_opened_at=datetime.now(UTC),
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
    # Inclusive of today: the window ends 15 days from now.
    assert data["active_quarter"]["days_remaining"] == 16


def _login(client: TestClient, username: str) -> None:
    login = client.post(
        "/api/v1/auth/login",
        json={"username": username, "password": "Password123!"},
    )
    assert login.status_code == 200
    client.cookies.set("vp_session", login.cookies.get("vp_session"))


def _open_quarter(db: Session) -> Quarter:
    today = business_today()
    quarter = Quarter(
        financial_year="FY27",
        quarter="Q1",
        start_date=today - timedelta(days=90),
        end_date=today - timedelta(days=1),
        grading_start_date=today - timedelta(days=5),
        grading_end_date=today + timedelta(days=15),
        window_opened_at=datetime.now(UTC),
    )
    db.add(quarter)
    db.flush()
    return quarter


def _employee(
    db: Session,
    eid: str,
    manager: User | None,
    *,
    active: bool = True,
    grade: str | None = None,
    quarter: Quarter | None = None,
    status: str = "Submitted",
) -> Employee:
    emp = Employee(
        eid=eid,
        employee_name=f"Employee {eid}",
        joining_date=business_today() - timedelta(days=400),
        manager_id=manager.id if manager else None,
        is_active=active,
    )
    db.add(emp)
    db.flush()
    if grade and quarter and manager:
        db.add(
            QuarterlyGrade(
                employee_id=emp.id,
                quarter_id=quarter.id,
                grade=grade,
                not_payable_reason="Below threshold" if grade == "Not Payable" else None,
                graded_by=manager.id,
                status=status,
            )
        )
    return emp


def test_grade_distribution_counts_grades_as_saved_by_the_grading_screen(
    client: TestClient, db_session: Session
) -> None:
    payroll = _create_user(db_session, "payroll_user", "Payroll")
    mgr = _create_user(db_session, "manager1", "Manager")
    quarter = _open_quarter(db_session)
    for i, grade in enumerate(["Grade A", "Grade A", "Grade B", "Grade C", "Not Payable"]):
        _employee(db_session, f"G{i}", mgr, grade=grade, quarter=quarter)
    # Legacy short value must keep working.
    _employee(db_session, "G9", mgr, grade="A", quarter=quarter)
    db_session.commit()

    _login(client, payroll.username)
    data = client.get("/api/v1/dashboard/summary").json()

    assert data["grade_distribution"] == {
        "grade_a": 3,
        "grade_b": 1,
        "grade_c": 1,
        "grade_d": 0,
        "not_payable": 1,
    }
    assert data["not_payable_count"] == 1
    assert data["graded_count"] == 6


def test_drafts_and_inactive_employees_do_not_inflate_completion(
    client: TestClient, db_session: Session
) -> None:
    payroll = _create_user(db_session, "payroll_user", "Payroll")
    mgr = _create_user(db_session, "manager1", "Manager")
    quarter = _open_quarter(db_session)
    _employee(db_session, "E1", mgr, grade="Grade A", quarter=quarter)
    _employee(db_session, "E2", mgr, grade="Grade B", quarter=quarter, status="Draft")
    # Submitted grade for an employee who has since left must not count.
    _employee(db_session, "E3", mgr, active=False, grade="Grade A", quarter=quarter)
    db_session.commit()

    _login(client, payroll.username)
    data = client.get("/api/v1/dashboard/summary").json()

    assert data["total_employees"] == 2
    assert data["graded_count"] == 1
    assert data["pending_grade_count"] == 1
    assert data["completion_percentage"] == 50.0
    assert data["grade_distribution"]["grade_a"] == 1


def test_manager_rows_add_up_to_total_including_unassigned_and_non_manager_owners(
    client: TestClient, db_session: Session
) -> None:
    payroll = _create_user(db_session, "payroll_user", "Payroll")
    mgr = _create_user(db_session, "manager1", "Manager")
    payroll = _create_user(db_session, "payroll1", "Payroll")
    quarter = _open_quarter(db_session)
    _employee(db_session, "E1", mgr, grade="Grade A", quarter=quarter)
    _employee(db_session, "E2", mgr)
    _employee(db_session, "E3", payroll)
    _employee(db_session, "E4", None)
    _employee(db_session, "E5", None)
    db_session.commit()

    _login(client, payroll.username)
    data = client.get("/api/v1/dashboard/summary").json()

    rows = {r["manager_name"]: r for r in data["manager_progress"]}
    assert set(rows) == {"Manager1", "Payroll1", "Unassigned"}
    assert rows["Unassigned"]["manager_id"] is None
    assert rows["Unassigned"]["total_employees"] == 2
    assert rows["Manager1"]["graded"] == 1
    assert rows["Manager1"]["completion_percentage"] == 50.0
    assert sum(r["total_employees"] for r in rows.values()) == data["total_employees"] == 5
    assert sum(r["graded"] for r in rows.values()) == data["graded_count"] == 1
    # "Unassigned" is always listed last.
    assert data["manager_progress"][-1]["manager_name"] == "Unassigned"


def test_dashboard_and_alerts_report_the_same_pending_count(
    client: TestClient, db_session: Session
) -> None:
    payroll = _create_user(db_session, "payroll_user", "Payroll")
    mgr = _create_user(db_session, "manager1", "Manager")
    quarter = _open_quarter(db_session)
    _employee(db_session, "E1", mgr, grade="Grade A", quarter=quarter)
    _employee(db_session, "E2", mgr)
    _employee(db_session, "E3", None)  # unassigned employees are still pending
    _employee(db_session, "E4", mgr, active=False, grade="Grade B", quarter=quarter)
    db_session.commit()

    _login(client, payroll.username)
    dashboard = client.get("/api/v1/dashboard/summary").json()
    alerts = client.get("/api/v1/notifications/alerts").json()

    assert dashboard["pending_grade_count"] == 2
    assert [a["pending_count"] for a in alerts] == [2]


def test_manager_with_no_team_still_gets_an_empty_row(
    client: TestClient, db_session: Session
) -> None:
    mgr = _create_user(db_session, "manager1", "Manager")
    _open_quarter(db_session)
    db_session.commit()

    _login(client, mgr.username)
    data = client.get("/api/v1/dashboard/summary").json()

    assert data["total_employees"] == 0
    assert data["completion_percentage"] == 0.0
    assert [r["manager_name"] for r in data["manager_progress"]] == ["Manager1"]


# ---------------------------------------------------------------------------
# Manager dashboard
# ---------------------------------------------------------------------------


def _past_quarter(db: Session, label: str = "Q4", days_ago: int = 200) -> Quarter:
    today = business_today()
    quarter = Quarter(
        financial_year="FY26",
        quarter=label,
        start_date=today - timedelta(days=days_ago + 90),
        end_date=today - timedelta(days=days_ago),
        grading_start_date=today - timedelta(days=days_ago - 1),
        grading_end_date=today - timedelta(days=days_ago - 21),
        window_opened_at=datetime.now(UTC),
    )
    db.add(quarter)
    db.flush()
    return quarter


def _grade(db: Session, emp: Employee, manager: User, quarter: Quarter, grade: str) -> None:
    db.add(
        QuarterlyGrade(
            employee_id=emp.id,
            quarter_id=quarter.id,
            grade=grade,
            not_payable_reason="Below threshold" if grade == "Not Payable" else None,
            graded_by=manager.id,
            status="Submitted",
        )
    )


def test_manager_dashboard_requires_authentication_and_manager_role(
    client: TestClient, db_session: Session
) -> None:
    assert client.get("/api/v1/dashboard/manager").status_code == 401

    payroll = _create_user(db_session, "payroll_user", "Payroll")
    _login(client, payroll.username)
    assert client.get("/api/v1/dashboard/manager").status_code == 403
    assert client.get("/api/v1/dashboard/manager/pending-employees").status_code == 403


def test_manager_dashboard_splits_team_into_submitted_draft_and_not_started(
    client: TestClient, db_session: Session
) -> None:
    mgr = _create_user(db_session, "manager1", "Manager")
    other = _create_user(db_session, "manager2", "Manager")
    quarter = _open_quarter(db_session)
    _employee(db_session, "E1", mgr, grade="Grade A", quarter=quarter)
    _employee(db_session, "E2", mgr, grade="Not Payable", quarter=quarter)
    _employee(db_session, "E3", mgr, grade="Grade B", quarter=quarter, status="Draft")
    _employee(db_session, "E4", mgr)
    _employee(db_session, "E5", mgr, active=False, grade="Grade A", quarter=quarter)
    _employee(db_session, "E6", other, grade="Grade A", quarter=quarter)
    db_session.commit()

    _login(client, mgr.username)
    data = client.get("/api/v1/dashboard/manager").json()

    assert data["manager_name"] == "Manager1"
    assert data["quarter"]["is_window_open"] is True
    assert data["quarter"]["status"] == "Open"
    assert data["team"] == {
        "total": 4,
        "submitted": 2,
        "draft": 1,
        "not_started": 1,
        "not_payable": 1,
        "completion_percentage": 50.0,
    }
    # Drafts never show in the distribution; only submitted grades do.
    assert data["grade_distribution"]["grade_a"] == 1
    assert data["grade_distribution"]["grade_b"] == 0
    assert data["grade_distribution"]["not_payable"] == 1
    assert [q["label"] for q in data["available_quarters"]] == ["FY27 Q1"]
    assert data["quarter_windows"]


def test_manager_dashboard_trend_and_past_quarter_selection(
    client: TestClient, db_session: Session
) -> None:
    mgr = _create_user(db_session, "manager1", "Manager")
    current = _open_quarter(db_session)
    past = _past_quarter(db_session)
    e1 = _employee(db_session, "E1", mgr, grade="Grade A", quarter=current)
    e2 = _employee(db_session, "E2", mgr)
    _grade(db_session, e1, mgr, past, "Grade B")
    _grade(db_session, e2, mgr, past, "Grade C")
    db_session.commit()

    _login(client, mgr.username)

    active = client.get("/api/v1/dashboard/manager").json()
    assert [t["label"] for t in active["trend"]] == ["FY26 Q4", "FY27 Q1"]
    assert [t["completion_percentage"] for t in active["trend"]] == [100.0, 50.0]

    selected = client.get(f"/api/v1/dashboard/manager?quarter_id={past.id}").json()
    assert selected["quarter"]["id"] == past.id
    assert selected["quarter"]["is_window_open"] is False
    assert selected["team"]["submitted"] == 2
    assert selected["grade_distribution"]["grade_b"] == 1
    assert selected["grade_distribution"]["grade_c"] == 1
    assert [t["label"] for t in selected["trend"]] == ["FY26 Q4"]
    assert {q["label"] for q in selected["available_quarters"]} == {"FY26 Q4", "FY27 Q1"}

    assert client.get("/api/v1/dashboard/manager?quarter_id=9999").status_code == 404


def test_manager_dashboard_without_any_quarter_is_empty_not_an_error(
    client: TestClient, db_session: Session
) -> None:
    mgr = _create_user(db_session, "manager1", "Manager")
    _employee(db_session, "E1", mgr)
    db_session.commit()

    _login(client, mgr.username)
    data = client.get("/api/v1/dashboard/manager").json()

    assert data["quarter"] is None
    assert data["team"]["total"] == 1
    assert data["team"]["not_started"] == 1
    assert data["trend"] == []


def test_pending_employees_lists_only_unsubmitted_direct_reports(
    client: TestClient, db_session: Session
) -> None:
    mgr = _create_user(db_session, "manager1", "Manager")
    other = _create_user(db_session, "manager2", "Manager")
    quarter = _open_quarter(db_session)
    _employee(db_session, "E1", mgr, grade="Grade A", quarter=quarter)  # submitted
    _employee(db_session, "E2", mgr, grade="Grade B", quarter=quarter, status="Draft")
    _employee(db_session, "E3", mgr)
    _employee(db_session, "E4", mgr, active=False)
    _employee(db_session, "E5", other)
    db_session.commit()

    _login(client, mgr.username)

    everyone = client.get("/api/v1/dashboard/manager/pending-employees").json()
    assert [(i["eid"], i["status"], i["draft_grade"]) for i in everyone["items"]] == [
        ("E2", "Draft", "Grade B"),
        ("E3", "Not Started", None),
    ]
    assert everyone["total"] == 2

    drafts = client.get("/api/v1/dashboard/manager/pending-employees?status=draft").json()
    assert [i["eid"] for i in drafts["items"]] == ["E2"]

    not_started = client.get(
        "/api/v1/dashboard/manager/pending-employees?status=not_started"
    ).json()
    assert [i["eid"] for i in not_started["items"]] == ["E3"]

    bad = client.get("/api/v1/dashboard/manager/pending-employees?status=bogus")
    assert bad.status_code == 422


def test_pending_employees_are_paginated_and_clamped(
    client: TestClient, db_session: Session
) -> None:
    mgr = _create_user(db_session, "manager1", "Manager")
    _open_quarter(db_session)
    for i in range(1, 26):
        _employee(db_session, f"P{i:03d}", mgr)
    db_session.commit()

    _login(client, mgr.username)
    base = "/api/v1/dashboard/manager/pending-employees"

    first = client.get(f"{base}?page=1&page_size=10").json()
    assert (first["total"], first["total_pages"], len(first["items"])) == (25, 3, 10)

    last = client.get(f"{base}?page=99&page_size=10").json()
    assert last["page"] == 3
    assert [i["eid"] for i in last["items"]] == [f"P{i:03d}" for i in range(21, 26)]


def test_pending_employees_for_a_past_quarter_use_that_quarters_grades(
    client: TestClient, db_session: Session
) -> None:
    mgr = _create_user(db_session, "manager1", "Manager")
    current = _open_quarter(db_session)
    past = _past_quarter(db_session)
    e1 = _employee(db_session, "E1", mgr)
    e2 = _employee(db_session, "E2", mgr)
    _grade(db_session, e1, mgr, past, "Grade A")
    _grade(db_session, e2, mgr, current, "Grade A")
    db_session.commit()

    _login(client, mgr.username)
    base = "/api/v1/dashboard/manager/pending-employees"
    assert [i["eid"] for i in client.get(base).json()["items"]] == ["E1"]
    assert [i["eid"] for i in client.get(f"{base}?quarter_id={past.id}").json()["items"]] == ["E2"]


def test_manager_drilldown_payroll_can_view_any_manager_and_unassigned(
    client: TestClient, db_session: Session
) -> None:
    payroll = _create_user(db_session, "payroll_user", "Payroll")
    mgr = _create_user(db_session, "drill_mgr", "Manager")
    quarter = _open_quarter(db_session)

    # Mgr direct reports
    e1 = _employee(db_session, "M001", mgr, grade="Grade A", quarter=quarter)  # Submitted
    e2 = _employee(db_session, "M002", mgr, grade="Grade B", quarter=quarter, status="Draft")
    e3 = _employee(db_session, "M003", mgr)  # Not started
    e4 = _employee(db_session, "M004", mgr, grade="Not Payable", quarter=quarter)
    # Give e4 a not payable reason
    qg4 = db_session.query(QuarterlyGrade).filter_by(employee_id=e4.id, quarter_id=quarter.id).first()
    if qg4:
        qg4.not_payable_reason = "Probation period incomplete"

    # Inactive direct report (should not appear)
    _employee(db_session, "M005", mgr, active=False)

    # Unassigned active employee
    e_unassigned = _employee(db_session, "U001", None)
    db_session.commit()

    _login(client, payroll.username)

    # Drill down into mgr
    res = client.get(f"/api/v1/dashboard/managers/{mgr.id}/drilldown")
    assert res.status_code == 200
    data = res.json()
    assert data["manager_id"] == mgr.id
    assert data["manager_name"] == "Drill_Mgr"
    assert data["total_employees"] == 4
    assert data["graded_count"] == 2  # M001 (A) and M004 (NP)
    assert data["draft_count"] == 1   # M002
    assert data["not_started_count"] == 1  # M003
    assert data["completion_percentage"] == 50.0
    assert data["grade_distribution"]["grade_a"] == 1
    assert data["grade_distribution"]["not_payable"] == 1

    eids = [emp["eid"] for emp in data["employees"]]
    assert eids == ["M001", "M002", "M003", "M004"]
    np_emp = next(emp for emp in data["employees"] if emp["eid"] == "M004")
    assert np_emp["status"] == "Submitted"
    assert np_emp["grade"] == "Not Payable"
    assert np_emp["not_payable_reason"] == "Probation period incomplete"

    # Drill down into Unassigned (0)
    res_unassigned = client.get("/api/v1/dashboard/managers/0/drilldown")
    assert res_unassigned.status_code == 200
    u_data = res_unassigned.json()
    assert u_data["manager_id"] is None
    assert u_data["manager_name"] == "Unassigned"
    assert u_data["total_employees"] == 1
    assert u_data["employees"][0]["eid"] == "U001"
    assert u_data["employees"][0]["status"] == "Not Started"


def test_manager_drilldown_manager_can_only_view_own_team(
    client: TestClient, db_session: Session
) -> None:
    mgr1 = _create_user(db_session, "manager1", "Manager")
    mgr2 = _create_user(db_session, "manager2", "Manager")
    quarter = _open_quarter(db_session)
    _employee(db_session, "E101", mgr1, grade="Grade A", quarter=quarter)
    _employee(db_session, "E201", mgr2)
    _employee(db_session, "U101", None)
    db_session.commit()

    _login(client, mgr1.username)

    # Manager 1 viewing own team
    res_own = client.get(f"/api/v1/dashboard/managers/{mgr1.id}/drilldown")
    assert res_own.status_code == 200
    assert res_own.json()["manager_id"] == mgr1.id
    assert len(res_own.json()["employees"]) == 1

    # Manager 1 viewing Manager 2's team -> 403 Forbidden
    res_other = client.get(f"/api/v1/dashboard/managers/{mgr2.id}/drilldown")
    assert res_other.status_code == 403
    assert res_other.json()["error"]["code"] == "forbidden"

    # Manager 1 viewing Unassigned pool (0) -> 403 Forbidden
    res_unassigned = client.get("/api/v1/dashboard/managers/0/drilldown")
    assert res_unassigned.status_code == 403
    assert res_unassigned.json()["error"]["code"] == "forbidden"


def test_manager_drilldown_not_found(
    client: TestClient, db_session: Session
) -> None:
    payroll = _create_user(db_session, "payroll_user", "Payroll")
    mgr = _create_user(db_session, "mgr_user", "Manager")
    db_session.commit()

    _login(client, payroll.username)

    # Non-existent manager
    res_bad_mgr = client.get("/api/v1/dashboard/managers/99999/drilldown")
    assert res_bad_mgr.status_code == 404
    assert res_bad_mgr.json()["error"]["code"] == "not_found"

    # Non-existent quarter
    res_bad_quarter = client.get(f"/api/v1/dashboard/managers/{mgr.id}/drilldown?quarter_id=99999")
    assert res_bad_quarter.status_code == 404
    assert res_bad_quarter.json()["error"]["code"] == "not_found"

