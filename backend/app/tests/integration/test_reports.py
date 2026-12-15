from collections.abc import Generator
from datetime import date, datetime, timezone
from decimal import Decimal
import io

import openpyxl
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.deps import get_db
from app.api.v1.reports import retired_router
from app.core.config import get_settings
from app.core.security import hash_password
from app.db.base import Base
from app.db.models.audit_log import AuditLog
from app.db.models.auth import UserCredential
from app.db.models.calculation import PayoutCalculation
from app.db.models.company_performance import CompanyPerformance
from app.db.models.employee import Employee
from app.db.models.grade import QuarterlyGrade
from app.db.models.policy import GradeRule, PolicyVersion
from app.db.models.quarter import Quarter
from app.db.models.salary_history import SalaryHistory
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
    app.include_router(retired_router, prefix=settings.api_prefix)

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


def _seed_reporting_data(db: Session) -> tuple[Quarter, User, User, Employee]:
    payroll = _create_user(db, "payroll_rep", "Payroll")
    admin = _create_user(db, "admin_rep", "Admin")
    manager = _create_user(db, "manager_rep", "Manager")

    quarter = Quarter(
        financial_year="FY27",
        quarter="Q1",
        start_date=date(2026, 4, 1),
        end_date=date(2026, 6, 30),
    )
    db.add(quarter)
    db.flush()

    policy = PolicyVersion(
        version="FY27-V1.0",
        name="Corporate Policy",
        description="Standard policy",
        effective_from=date(2026, 4, 1),
        status="Active",
        individual_weight_percentage=Decimal("80.00"),
        company_weight_percentage=Decimal("20.00"),
        target_variable_percentage=Decimal("10.00"),
        proration_method="calendar_days",
        resigned_employee_eligible=False,
        created_by=payroll.id,
    )
    db.add(policy)
    db.flush()

    # Employee with potential formula trigger name to test sanitization
    emp = Employee(
        eid="=EMP001",
        employee_name="@Malicious Formula User",
        manager_id=manager.id,
        joining_date=date(2025, 1, 1),
        is_active=True,
    )
    db.add(emp)
    db.flush()

    calc = PayoutCalculation(
        quarter_id=quarter.id,
        employee_id=emp.id,
        policy_version_id=policy.id,
        company_performance_id=None,
        eligible_amount=Decimal("30000.00"),
        grade_factor=Decimal("1.0000"),
        company_factor=Decimal("1.0000"),
        performance_factor=Decimal("1.0000"),
        proration_factor=Decimal("1.0000"),
        calculated_amount=Decimal("30000.00"),
        status="Calculated",
        input_snapshot={
            "annual_base_salary": "1200000.00",
            "grade": "Grade A",
            "grade_multiplier": "1.0000",
            "company_percentage": "100.00",
            "company_factor": "1.0000",
        },
        calculated_by=payroll.id,
    )
    db.add(calc)

    grade = QuarterlyGrade(
        employee_id=emp.id,
        quarter_id=quarter.id,
        graded_by=manager.id,
        grade="Grade A",
        status="Submitted",
    )
    db.add(grade)

    audit = AuditLog(
        user_id=payroll.id,
        action="CALCULATION_COMMIT",
        entity_type="PayoutCalculation",
        entity_id=calc.id,
        details={"quarter_id": quarter.id, "count": 1},
    )
    db.add(audit)
    db.commit()

    return quarter, payroll, admin, emp


def _add_graded_employee(
    db: Session,
    eid: str,
    manager: User,
    quarter: Quarter,
    *,
    exit_date: date | None = None,
    **grade_fields: object,
) -> None:
    employee = Employee(
        eid=eid,
        employee_name=f"Sample {eid}",
        manager_id=manager.id,
        joining_date=date(2025, 1, 1),
        exit_date=exit_date,
        is_active=exit_date is None,
    )
    db.add(employee)
    db.flush()
    db.add(
        QuarterlyGrade(
            employee_id=employee.id,
            quarter_id=quarter.id,
            graded_by=manager.id,
            **grade_fields,
        )
    )
    db.commit()


def test_grading_export_has_only_the_quarters_submitted_grades(
    client: TestClient, db_session: Session
) -> None:
    quarter, payroll, _, employee = _seed_reporting_data(db_session)
    manager = db_session.query(User).filter(User.username == "manager_rep").one()
    employee.manager_id = _create_user(db_session, "replacement_mgr", "Manager").id
    other_quarter = Quarter(
        financial_year="FY27",
        quarter="Q2",
        start_date=date(2026, 7, 1),
        end_date=date(2026, 9, 30),
    )
    db_session.add(other_quarter)
    db_session.commit()

    _add_graded_employee(
        db_session,
        "EMP002",
        manager,
        quarter,
        exit_date=date(2026, 7, 20),
        grade="Not Payable",
        not_payable_reason="=HYPERLINK(1)\x07 left early",
        status="Submitted",
        # 20:00 UTC is already the next day in Asia/Kolkata.
        graded_at=datetime(2026, 7, 10, 20, 0, tzinfo=timezone.utc),
    )
    _add_graded_employee(db_session, "EMP003", manager, quarter, grade="Grade B", status="Draft")
    _add_graded_employee(
        db_session, "EMP004", manager, other_quarter, grade="Grade C", status="Submitted"
    )
    _add_graded_employee(
        db_session,
        "EMP005",
        manager,
        quarter,
        grade="Grade A",
        status="Draft",
        reopen_comment="Please review this grade.",
    )

    _login(client, "payroll_rep")
    res = client.get(f"/api/v1/reports/grades/export?quarter_id={quarter.id}")

    assert res.status_code == 200
    assert 'filename="Grades_FY27_Q1.xlsx"' in res.headers["content-disposition"]
    sheet = openpyxl.load_workbook(io.BytesIO(res.content)).active
    rows = list(sheet.iter_rows(values_only=True))
    assert rows[0] == (
        "EID",
        "Employee Name",
        "Manager",
        "Manager Work Email",
        "Quarter",
        "Grade",
        "Not Payable Reason",
        "Submitted On",
        "Join Date",
        "Exit Date",
    )
    by_eid = {row[0]: dict(zip(rows[0], row, strict=True)) for row in rows[1:]}
    assert set(by_eid) == {"'=EMP001", "EMP002"}
    reassigned = by_eid["'=EMP001"]
    assert reassigned["Employee Name"] == "'@Malicious Formula User"
    assert reassigned["Manager"] == "Manager Rep"
    assert reassigned["Manager Work Email"] == manager.email
    assert reassigned["Exit Date"] is None
    exited = by_eid["EMP002"]
    assert exited["Manager"] == "Manager Rep"
    assert exited["Manager Work Email"] == manager.email
    assert exited["Quarter"] == "FY27 Q1"
    assert exited["Grade"] == "Not Payable"
    assert exited["Not Payable Reason"] == "'=HYPERLINK(1) left early"
    assert exited["Submitted On"].date() == date(2026, 7, 11)
    assert exited["Join Date"].date() == date(2025, 1, 1)
    assert exited["Exit Date"].date() == date(2026, 7, 20)
    assert all(cell.data_type != "f" for row in sheet.iter_rows() for cell in row)

    audit = db_session.query(AuditLog).filter(AuditLog.action == "grading_export_downloaded").one()
    assert audit.user_id == payroll.id
    assert audit.entity_id == quarter.id
    assert audit.details["row_count"] == 2


def test_grading_export_is_payroll_only(client: TestClient, db_session: Session) -> None:
    quarter, _, _, _ = _seed_reporting_data(db_session)
    url = f"/api/v1/reports/grades/export?quarter_id={quarter.id}"

    assert client.get(url).status_code == 401
    for username in ("admin_rep", "manager_rep"):
        _login(client, username)
        assert client.get(url).status_code == 403

    assert (
        db_session.query(AuditLog).filter(AuditLog.action == "grading_export_downloaded").count()
        == 0
    )


def test_grading_export_unknown_quarter(client: TestClient, db_session: Session) -> None:
    _seed_reporting_data(db_session)
    _login(client, "payroll_rep")

    assert client.get("/api/v1/reports/grades/export?quarter_id=999").status_code == 404


def test_payout_report_permissions(client: TestClient, db_session: Session) -> None:
    quarter, payroll, admin, emp = _seed_reporting_data(db_session)
    manager = _create_user(db_session, "other_mgr", "Manager")

    # Manager should be forbidden
    _login(client, "other_mgr")
    res = client.get(f"/api/v1/reports/payouts?quarter_id={quarter.id}")
    assert res.status_code == 403

    # Admin should also be forbidden from payout reports (salary data is strictly Payroll)
    _login(client, "admin_rep")
    res = client.get(f"/api/v1/reports/payouts?quarter_id={quarter.id}")
    assert res.status_code == 403

    # Payroll should succeed
    _login(client, "payroll_rep")
    res = client.get(f"/api/v1/reports/payouts?quarter_id={quarter.id}")
    assert res.status_code == 200
    data = res.json()
    assert data["summary"]["quarter_label"] == "FY27 Q1"
    assert data["summary"]["total_employees"] == 1
    assert data["summary"]["paid_employees_count"] == 1
    assert Decimal(str(data["summary"]["total_payout_amount"])) == Decimal("30000.00")
    assert len(data["items"]) == 1
    assert data["items"][0]["eid"] == "=EMP001"


def test_payout_excel_export_and_sanitization(client: TestClient, db_session: Session) -> None:
    quarter, payroll, _, _ = _seed_reporting_data(db_session)
    _login(client, "payroll_rep")

    res = client.get(f"/api/v1/reports/payouts/export/excel?quarter_id={quarter.id}")
    assert res.status_code == 200
    assert "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" in res.headers["content-type"]
    assert "attachment; filename=\"Variable_Pay_Disbursement_FY27_Q1.xlsx\"" in res.headers["content-disposition"]

    # Verify Excel contents and formula injection sanitization
    wb = openpyxl.load_workbook(filename=io.BytesIO(res.content))
    ws = wb.active
    # Row 4 is header, row 5 is first item
    # Column 1 is EID, Column 2 is Name
    eid_cell = ws.cell(row=5, column=1).value
    name_cell = ws.cell(row=5, column=2).value
    # Sanitization prepends single quote (') to cells starting with =, @, +, -
    assert eid_cell == "'=EMP001"
    assert name_cell == "'@Malicious Formula User"


def test_payout_csv_export_and_sanitization(client: TestClient, db_session: Session) -> None:
    quarter, payroll, _, _ = _seed_reporting_data(db_session)
    _login(client, "payroll_rep")

    res = client.get(f"/api/v1/reports/payouts/export/csv?quarter_id={quarter.id}")
    assert res.status_code == 200
    assert "text/csv" in res.headers["content-type"]
    assert "attachment; filename=\"Variable_Pay_Disbursement_FY27_Q1.csv\"" in res.headers["content-disposition"]

    csv_text = res.content.decode("utf-8")
    assert "'=EMP001" in csv_text
    assert "'@Malicious Formula User" in csv_text
    assert "30000.00" in csv_text


def test_manager_compliance_report(client: TestClient, db_session: Session) -> None:
    quarter, _, _, _ = _seed_reporting_data(db_session)
    url = f"/api/v1/reports/managers?quarter_id={quarter.id}"

    for username in ("admin_rep", "manager_rep"):
        _login(client, username)
        assert client.get(url).status_code == 403

    _login(client, "payroll_rep")
    res = client.get(url)
    assert res.status_code == 200
    data = res.json()
    assert data["quarter_label"] == "FY27 Q1"
    assert data["total_managers"] >= 1
    assert data["total_graded"] == 1
    mgr_item = next(i for i in data["items"] if i["manager_name"] == "Manager Rep")
    assert mgr_item["total_reports"] == 1
    assert mgr_item["graded_count"] == 1
    assert mgr_item["pending_count"] == 0
    assert mgr_item["grade_a_count"] == 1


def test_audit_trail_report_and_csv(client: TestClient, db_session: Session) -> None:
    quarter, payroll, admin, _ = _seed_reporting_data(db_session)

    _login(client, "admin_rep")
    # Fetch JSON audit report
    res = client.get("/api/v1/reports/audit?limit=50")
    assert res.status_code == 200
    data = res.json()
    assert data["total_events"] >= 1
    assert any(e["action"] == "CALCULATION_COMMIT" for e in data["events"])

    # Download CSV audit log
    res_csv = client.get("/api/v1/reports/audit/export/csv")
    assert res_csv.status_code == 200
    assert "text/csv" in res_csv.headers["content-type"]
    assert "CALCULATION_COMMIT" in res_csv.content.decode("utf-8")
