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
from app.api.v1.calculations import router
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


def _seed_test_data(db: Session, creator_id: int) -> tuple[Quarter, PolicyVersion]:
    # 1. Create Quarter FY27 Q1 (91 days: April 1 to June 30)
    quarter = Quarter(
        financial_year="FY27",
        quarter="Q1",
        start_date=date(2026, 4, 1),
        end_date=date(2026, 6, 30),
    )
    db.add(quarter)
    db.flush()

    # 2. Create Active Policy: 80% Individual, 20% Company, 10% Target Variable
    policy = PolicyVersion(
        version="FY27-V1.0",
        name="Corporate Variable Pay Policy",
        description="Standard 80/20 variable compensation",
        effective_from=date(2026, 4, 1),
        status="Active",
        individual_weight_percentage=Decimal("80.00"),
        company_weight_percentage=Decimal("20.00"),
        target_variable_percentage=Decimal("10.00"),
        proration_method="calendar_days",
        resigned_employee_eligible=False,
        created_by=creator_id,
    )
    db.add(policy)
    db.flush()

    rules = [
        GradeRule(policy_version_id=policy.id, grade="Grade A", payout_percentage=Decimal("100.00")),
        GradeRule(policy_version_id=policy.id, grade="Grade B", payout_percentage=Decimal("80.00")),
        GradeRule(policy_version_id=policy.id, grade="Grade C", payout_percentage=Decimal("60.00")),
        GradeRule(policy_version_id=policy.id, grade="Grade D", payout_percentage=Decimal("40.00")),
        GradeRule(policy_version_id=policy.id, grade="Not Payable", payout_percentage=Decimal("0.00")),
    ]
    db.add_all(rules)

    # 3. Company Performance: 100.00%
    cp = CompanyPerformance(
        quarter_id=quarter.id,
        performance_percentage=Decimal("100.00"),
        effective_date=date(2026, 6, 30),
        remarks="FY27 Q1 Audit Close",
    )
    db.add(cp)

    # 4. Employees & Salaries & Grades
    # Employee 1: Full Quarter, Grade A, Base 1,200,000 -> Target Var 30,000 -> Payout 30,000.00
    emp1 = Employee(
        eid="EMP001",
        employee_name="Aarav Sharma",
        joining_date=date(2024, 1, 1),
        is_active=True,
    )
    # Employee 2: Full Quarter, Grade B, Base 1,000,000 -> Target Var 25,000 -> Payout 21,000.00
    emp2 = Employee(
        eid="EMP002",
        employee_name="Bhavna Patel",
        joining_date=date(2024, 1, 1),
        is_active=True,
    )
    # Employee 3: Mid-quarter joiner (May 16, 2026: 46 of 91 days), Grade A, Base 1,200,000
    emp3 = Employee(
        eid="EMP003",
        employee_name="Chirag Dave",
        joining_date=date(2026, 5, 16),
        is_active=True,
    )
    # Employee 4: Not Payable, Base 800,000 -> Payout 0.00, Excluded
    emp4 = Employee(
        eid="EMP004",
        employee_name="Divya Rao",
        joining_date=date(2024, 1, 1),
        is_active=True,
    )
    db.add_all([emp1, emp2, emp3, emp4])
    db.flush()

    # Salaries
    salaries = [
        SalaryHistory(employee_id=emp1.id, financial_year="FY27", salary_amount=Decimal("1200000.00"), effective_date=date(2026, 4, 1)),
        SalaryHistory(employee_id=emp2.id, financial_year="FY27", salary_amount=Decimal("1000000.00"), effective_date=date(2026, 4, 1)),
        SalaryHistory(employee_id=emp3.id, financial_year="FY27", salary_amount=Decimal("1200000.00"), effective_date=date(2026, 5, 16)),
        SalaryHistory(employee_id=emp4.id, financial_year="FY27", salary_amount=Decimal("800000.00"), effective_date=date(2026, 4, 1)),
    ]
    db.add_all(salaries)

    # Grades
    grades = [
        QuarterlyGrade(employee_id=emp1.id, quarter_id=quarter.id, grade="Grade A", status="Submitted", graded_by=creator_id),
        QuarterlyGrade(employee_id=emp2.id, quarter_id=quarter.id, grade="Grade B", status="Submitted", graded_by=creator_id),
        QuarterlyGrade(employee_id=emp3.id, quarter_id=quarter.id, grade="Grade A", status="Submitted", graded_by=creator_id),
        QuarterlyGrade(employee_id=emp4.id, quarter_id=quarter.id, grade="Not Payable", not_payable_reason="PIP ongoing", status="Submitted", graded_by=creator_id),
    ]
    db.add_all(grades)

    db.commit()
    return quarter, policy


def test_calculations_unauthenticated_returns_401(client: TestClient) -> None:
    res = client.get("/api/v1/calculations/preview?quarter_id=1")
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "unauthorized"


def test_calculations_manager_forbidden_returns_403(
    client: TestClient, db_session: Session
) -> None:
    _create_user(db_session, "manager_bob", "Manager")
    _login(client, "manager_bob")

    res = client.get("/api/v1/calculations/preview?quarter_id=1")
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "forbidden"


def test_calculations_admin_forbidden_returns_403(
    client: TestClient, db_session: Session
) -> None:
    _create_user(db_session, "admin_user", "Admin")
    _login(client, "admin_user")

    res = client.get("/api/v1/calculations/preview?quarter_id=1")
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "forbidden"


def test_calculation_preview_success_and_math_verification(
    client: TestClient, db_session: Session
) -> None:
    payroll_user = _create_user(db_session, "payroll_alice", "Payroll")
    quarter, _ = _seed_test_data(db_session, payroll_user.id)
    _login(client, "payroll_alice")

    res = client.get(f"/api/v1/calculations/preview?quarter_id={quarter.id}")
    assert res.status_code == 200
    data = res.json()

    summary = data["summary"]
    items = data["items"]

    assert summary["quarter_label"] == "FY27 Q1"
    assert summary["total_employees"] == 4
    assert summary["calculated_count"] == 3
    assert summary["excluded_count"] == 1
    assert summary["has_company_performance"] is True

    # Check Employee 1 (Grade A, full quarter)
    emp1_item = next(i for i in items if i["eid"] == "EMP001")
    assert Decimal(str(emp1_item["base_salary"])) == Decimal("1200000.00")
    assert Decimal(str(emp1_item["eligible_amount"])) == Decimal("30000.00")
    assert emp1_item["grade"] == "Grade A"
    assert Decimal(str(emp1_item["grade_factor"])) == Decimal("1.0000")
    assert Decimal(str(emp1_item["company_factor"])) == Decimal("1.0000")
    assert Decimal(str(emp1_item["performance_factor"])) == Decimal("1.0000")
    assert Decimal(str(emp1_item["proration_factor"])) == Decimal("1.0000")
    assert Decimal(str(emp1_item["calculated_amount"])) == Decimal("30000.00")
    assert emp1_item["status"] == "Calculated"

    # Check Employee 2 (Grade B: 0.80 ind factor * 0.80 wt + 1.00 co factor * 0.20 wt = 0.84 performance factor)
    emp2_item = next(i for i in items if i["eid"] == "EMP002")
    assert Decimal(str(emp2_item["base_salary"])) == Decimal("1000000.00")
    assert Decimal(str(emp2_item["eligible_amount"])) == Decimal("25000.00")
    assert emp2_item["grade"] == "Grade B"
    assert Decimal(str(emp2_item["grade_factor"])) == Decimal("0.8000")
    assert Decimal(str(emp2_item["company_factor"])) == Decimal("1.0000")
    assert Decimal(str(emp2_item["performance_factor"])) == Decimal("0.8400")
    assert Decimal(str(emp2_item["proration_factor"])) == Decimal("1.0000")
    # 25,000 * 0.84 = 21,000.00
    assert Decimal(str(emp2_item["calculated_amount"])) == Decimal("21000.00")
    assert emp2_item["status"] == "Calculated"

    # Check Employee 3 (Mid-quarter joiner: 46 days of 91 days = 0.5055 proration)
    emp3_item = next(i for i in items if i["eid"] == "EMP003")
    assert emp3_item["active_days"] == 46
    assert emp3_item["total_quarter_days"] == 91
    assert Decimal(str(emp3_item["proration_factor"])) == Decimal("0.5055")
    # 30,000 * 1.0000 * 0.5055 = 15,165.00
    assert Decimal(str(emp3_item["calculated_amount"])) == Decimal("15165.00")
    assert emp3_item["status"] == "Calculated"

    # Check Employee 4 (Not Payable)
    emp4_item = next(i for i in items if i["eid"] == "EMP004")
    assert emp4_item["grade"] == "Not Payable"
    assert Decimal(str(emp4_item["grade_factor"])) == Decimal("0.0000")
    assert Decimal(str(emp4_item["calculated_amount"])) == Decimal("0.00")
    assert emp4_item["status"] == "Excluded"
    assert "PIP ongoing" in emp4_item["reason"]


def test_calculation_run_commit_and_retrieval(
    client: TestClient, db_session: Session
) -> None:
    payroll_user = _create_user(db_session, "payroll_alice", "Payroll")
    quarter, _ = _seed_test_data(db_session, payroll_user.id)
    _login(client, "payroll_alice")

    # Commit calculations run
    run_res = client.post(
        "/api/v1/calculations/run",
        json={"quarter_id": quarter.id, "notes": "Approved Q1 payout run"},
    )
    assert run_res.status_code == 200
    run_data = run_res.json()
    assert run_data["records_committed"] == 4
    assert Decimal(str(run_data["total_payout_amount"])) == Decimal("66165.00")  # 30,000 + 21,000 + 15,165

    # Check DB records
    saved_calcs = db_session.query(PayoutCalculation).filter_by(quarter_id=quarter.id).all()
    assert len(saved_calcs) == 4

    # Check that audit log was recorded
    audit_entry = (
        db_session.query(AuditLog)
        .filter_by(action="calculation_run_executed", entity_id=quarter.id)
        .first()
    )
    assert audit_entry is not None
    assert audit_entry.details["total_payout_amount"] == "66165.00"

    # Fetch via GET /api/v1/calculations
    get_res = client.get(f"/api/v1/calculations?quarter_id={quarter.id}")
    assert get_res.status_code == 200
    list_data = get_res.json()
    assert len(list_data["records"]) == 4
    assert Decimal(str(list_data["summary"]["total_payout_amount"])) == Decimal("66165.00")


def test_calculation_upcoming_quarter_rejected(
    client: TestClient, db_session: Session
) -> None:
    payroll_user = _create_user(db_session, "payroll_alice", "Payroll")
    _login(client, "payroll_alice")

    future_quarter = Quarter(
        financial_year="FY28",
        quarter="Q1",
        start_date=date(2027, 4, 1),
        end_date=date(2027, 6, 30),
    )
    db_session.add(future_quarter)
    db_session.commit()

    res = client.get(f"/api/v1/calculations/preview?quarter_id={future_quarter.id}")
    assert res.status_code == 400
    assert "has not ended yet" in res.json()["error"]["message"]

    # Also test an ongoing quarter
    today = date.today()
    ongoing_quarter = Quarter(
        financial_year="FY27",
        quarter="Q3",
        start_date=date(2026, 10, 1),
        end_date=date(2026, 12, 31),
    )
    db_session.add(ongoing_quarter)
    db_session.commit()

    res2 = client.get(f"/api/v1/calculations/preview?quarter_id={ongoing_quarter.id}")
    assert res2.status_code == 400
    assert "has not ended yet" in res2.json()["error"]["message"]
