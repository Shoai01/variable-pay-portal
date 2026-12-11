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
from app.api.v1.salary_history import router
from app.core.config import get_settings
from app.core.security import hash_password
from app.db.base import Base
from app.db.models.auth import UserCredential
from app.db.models.employee import Employee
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


def test_salary_history_unauthenticated_returns_401(client: TestClient) -> None:
    res = client.get("/api/v1/salary-history")
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "unauthorized"


def test_salary_history_manager_forbidden_returns_403(
    client: TestClient, db_session: Session
) -> None:
    _create_user(db_session, "mgr_user", "Manager")
    _login(client, "mgr_user")

    res = client.get("/api/v1/salary-history")
    assert res.status_code == 403
    assert "restricted to the Payroll role" in res.json()["error"]["message"]


def test_salary_history_payroll_allowed_admin_forbidden(
    client: TestClient, db_session: Session
) -> None:
    _create_user(db_session, "payroll_user", "Payroll")
    _create_user(db_session, "admin_user", "Admin")

    # Add an employee
    emp = Employee(
        eid="AE101",
        employee_name="John Doe",
        joining_date=date(2022, 1, 15),
        is_active=True,
    )
    db_session.add(emp)
    db_session.commit()

    # 1. Payroll access
    _login(client, "payroll_user")
    res_payroll = client.get("/api/v1/salary-history")
    assert res_payroll.status_code == 200
    data_payroll = res_payroll.json()
    assert data_payroll["total"] >= 1
    assert data_payroll["items"][0]["eid"] == "AE101"

    # 2. Admin manages accounts only
    client_admin = TestClient(client.app, raise_server_exceptions=False)
    _login(client_admin, "admin_user")
    res_admin = client_admin.get("/api/v1/salary-history")
    assert res_admin.status_code == 403


def test_salary_history_three_years_progression(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "payroll_lead", "Payroll")
    _login(client, "payroll_lead")

    emp = Employee(
        eid="AE202",
        employee_name="Jane Smith",
        joining_date=date(2021, 6, 1),
        is_active=True,
    )
    db_session.add(emp)
    db_session.commit()

    # Insert explicit 3-year history
    h1 = SalaryHistory(
        employee_id=emp.id,
        financial_year="FY24",
        salary_amount=Decimal("1000000.00"),
        increment_percentage=Decimal("10.00"),
        effective_date=date(2023, 4, 1),
    )
    h2 = SalaryHistory(
        employee_id=emp.id,
        financial_year="FY25",
        salary_amount=Decimal("1100000.00"),
        increment_percentage=Decimal("10.00"),
        effective_date=date(2024, 4, 1),
    )
    h3 = SalaryHistory(
        employee_id=emp.id,
        financial_year="FY26",
        salary_amount=Decimal("1232000.00"),
        increment_percentage=Decimal("12.00"),
        effective_date=date(2025, 4, 1),
    )
    db_session.add_all([h1, h2, h3])
    db_session.commit()

    res = client.get("/api/v1/salary-history?search=AE202")
    assert res.status_code == 200
    data = res.json()
    item = next(i for i in data["items"] if i["eid"] == "AE202")

    assert float(item["fy24_salary"]) == 1000000.00
    assert float(item["fy24_increment"]) == 10.00
    assert float(item["fy25_salary"]) == 1100000.00
    assert float(item["fy26_salary"]) == 1232000.00
    assert float(item["latest_salary"]) == 1232000.00
    # Growth: ((1232000 - 1000000) / 1000000) * 100 = 23.2%
    assert float(item["cumulative_growth_percentage"]) == 23.20


def test_salary_history_search_and_pagination(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "payroll_specialist", "Payroll")
    _login(client, "payroll_specialist")

    for i in range(1, 6):
        emp = Employee(
            eid=f"AE90{i}",
            employee_name=f"Worker {i}",
            joining_date=date(2023, 1, 1),
            is_active=True,
        )
        db_session.add(emp)
    db_session.commit()

    # Test pagination
    res_page = client.get("/api/v1/salary-history?page=1&page_size=2")
    assert res_page.status_code == 200
    data = res_page.json()
    assert len(data["items"]) == 2
    assert data["total"] >= 5
    assert data["total_pages"] >= 3

    # Test search
    res_search = client.get("/api/v1/salary-history?search=AE903")
    assert res_search.status_code == 200
    search_data = res_search.json()
    assert search_data["total"] == 1
    assert search_data["items"][0]["eid"] == "AE903"


def test_download_salary_template(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "payroll_dl", "Payroll")
    _login(client, "payroll_dl")

    res = client.get("/api/v1/salary-history/template")
    assert res.status_code == 200
    assert "spreadsheetml" in res.headers["Content-Type"]
    assert "salary_history_template.xlsx" in res.headers["Content-Disposition"]
    assert len(res.content) > 1000


def test_preview_and_commit_salary_import(client: TestClient, db_session: Session) -> None:
    _create_user(db_session, "payroll_importer", "Payroll")
    csrf_token = _login(client, "payroll_importer")

    # Add active employee
    emp = Employee(
        eid="AE501",
        employee_name="Target Person",
        joining_date=date(2022, 1, 1),
        is_active=True,
    )
    db_session.add(emp)
    db_session.commit()

    # 1. Preview with CSV
    csv_content = (
        "EID,Employee Name,Financial Year,Salary Amount,Increment %,Effective Date\n"
        "AE501,Target Person,FY25,850000.00,10.00,2024-04-01\n"
        "NONEXISTENT,Ghost,FY25,900000.00,5.00,2024-04-01\n"
    )
    files = {"file": ("salaries.csv", csv_content.encode("utf-8"), "text/csv")}
    res_prev = client.post("/api/v1/salary-history/import/preview", files=files)
    assert res_prev.status_code == 200
    prev_data = res_prev.json()

    assert prev_data["total_rows"] == 2
    assert prev_data["valid_rows"] == 1
    assert prev_data["invalid_rows"] == 1
    assert prev_data["creates_count"] == 1
    assert prev_data["rows"][0]["is_valid"] is True
    assert prev_data["rows"][1]["is_valid"] is False
    assert "not found" in prev_data["rows"][1]["errors"][0]

    # 2. Commit valid row
    commit_payload = {
        "rows": [
            {
                "eid": "AE501",
                "financial_year": "FY25",
                "salary_amount": "850000.00",
                "increment_percentage": "10.00",
                "effective_date": "2024-04-01",
            }
        ]
    }
    res_commit = client.post(
        "/api/v1/salary-history/import/commit",
        json=commit_payload,
        headers={"X-CSRF-Token": csrf_token},
    )
    assert res_commit.status_code == 200
    commit_data = res_commit.json()
    assert commit_data["status"] == "ok"
    assert commit_data["inserted_count"] == 1

    # Verify query
    res_get = client.get("/api/v1/salary-history?search=AE501")
    assert res_get.status_code == 200
    items = res_get.json()["items"]
    assert len(items) == 1
    assert float(items[0]["fy25_salary"]) == 850000.00
    assert float(items[0]["fy25_increment"]) == 10.00

