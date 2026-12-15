import io
from collections.abc import Generator
from datetime import date

import openpyxl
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


def test_manager_strictly_scoped_to_direct_reports(test_app: FastAPI, db_session: Session) -> None:
    # 1. Create two managers
    mgr1 = User(
        username="rajesh_m",
        full_name="Rajesh Malhotra",
        email="rajesh@example.com",
        role="Manager",
        is_active=True,
    )
    mgr2 = User(
        username="sunita_r",
        full_name="Sunita Reddy",
        email="sunita@example.com",
        role="Manager",
        is_active=True,
    )
    db_session.add_all([mgr1, mgr2])
    db_session.flush()

    db_session.add(UserCredential(user_id=mgr1.id, password_hash=hash_password("Pass123!")))
    db_session.add(UserCredential(user_id=mgr2.id, password_hash=hash_password("Pass123!")))

    # 2. Seed employees across managers and unassigned
    e1 = Employee(
        eid="AE101",
        employee_name="Report One",
        joining_date=date(2024, 1, 1),
        manager_id=mgr1.id,
        is_active=True,
    )
    e2 = Employee(
        eid="AE102",
        employee_name="Report Two",
        joining_date=date(2024, 2, 1),
        manager_id=mgr1.id,
        is_active=False,
    )
    e3 = Employee(
        eid="AE103",
        employee_name="Other Report",
        joining_date=date(2024, 3, 1),
        manager_id=mgr2.id,
        is_active=True,
    )
    e4 = Employee(
        eid="AE001",
        employee_name="Unassigned Emp",
        joining_date=date(2024, 4, 1),
        manager_id=None,
        is_active=True,
    )
    db_session.add_all([e1, e2, e3, e4])
    db_session.commit()

    # 3. Log in as Rajesh Malhotra (mgr1)
    client = TestClient(test_app)
    login_res = client.post(
        "/api/v1/auth/login",
        json={"username": "rajesh_m", "password": "Pass123!"},
    )
    assert login_res.status_code == 200
    csrf_token = login_res.json()["csrf_token"]
    client.headers.update({"X-CSRF-Token": csrf_token})

    # 4. Query employees as manager
    res = client.get("/api/v1/employees")
    assert res.status_code == 200
    body = res.json()

    # Strictly 2 direct reports (AE101 and AE102)
    assert body["total"] == 2
    assert body["summary"]["total"] == 2
    assert body["summary"]["active"] == 1
    assert body["summary"]["inactive"] == 1

    eids = [item["eid"] for item in body["items"]]
    assert eids == ["AE101", "AE102"]
    assert "AE103" not in eids
    assert "AE001" not in eids

    # 5. Manager is forbidden from employee import endpoints
    preview_res = client.post(
        "/api/v1/imports/preview",
        files={"file": ("test.csv", b"dummy", "text/csv")},
    )
    assert preview_res.status_code == 403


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


def _seed_employees(db_session: Session, count: int) -> None:
    db_session.add_all(
        Employee(
            eid=f"PG{i:03d}",
            employee_name=f"Paged Person {i}",
            joining_date=date(2024, 1, 1),
            is_active=True,
        )
        for i in range(1, count + 1)
    )
    db_session.commit()


def test_employee_pages_do_not_overlap_and_cover_all_rows(
    authenticated_client: TestClient, db_session: Session
) -> None:
    _seed_employees(db_session, 25)

    seen: list[str] = []
    for page in (1, 2, 3):
        body = authenticated_client.get(f"/api/v1/employees?page={page}&page_size=10").json()
        assert body["total"] == 25
        assert body["total_pages"] == 3
        assert body["page"] == page
        seen.extend(item["eid"] for item in body["items"])

    assert len(seen) == 25
    assert seen == sorted(seen)
    assert len(set(seen)) == 25


def test_employee_page_past_the_end_returns_last_page(
    authenticated_client: TestClient, db_session: Session
) -> None:
    _seed_employees(db_session, 25)

    body = authenticated_client.get("/api/v1/employees?page=50&page_size=10").json()
    assert body["page"] == 3
    assert [item["eid"] for item in body["items"]] == [f"PG{i:03d}" for i in range(21, 26)]


def test_employee_search_treats_wildcards_literally(
    authenticated_client: TestClient, db_session: Session
) -> None:
    _seed_employees(db_session, 3)
    db_session.add(
        Employee(
            eid="SP100",
            employee_name="100% Effort_Person",
            joining_date=date(2024, 1, 1),
            is_active=True,
        )
    )
    db_session.commit()

    for term, expected in (("%", 1), ("_", 1), ("100%", 1), ("Effort_P", 1)):
        body = authenticated_client.get("/api/v1/employees", params={"search": term}).json()
        assert body["total"] == expected, term
        assert body["items"][0]["eid"] == "SP100"


def test_employee_page_size_is_capped_by_the_api(authenticated_client: TestClient) -> None:
    assert authenticated_client.get("/api/v1/employees?page_size=101").status_code == 422
    assert authenticated_client.get("/api/v1/employees?page=0").status_code == 422


def test_get_manager_options_success_and_role_boundary(
    authenticated_client: TestClient, test_app: FastAPI, db_session: Session
) -> None:
    # 1. Seed managers and non-managers
    mgr_active = User(
        username="active_mgr",
        full_name="Active Manager",
        email="mgr_act@example.com",
        role="Manager",
        is_active=True,
    )
    mgr_inactive = User(
        username="inactive_mgr",
        full_name="Inactive Manager",
        email="mgr_inact@example.com",
        role="Manager",
        is_active=False,
    )
    admin_user = User(
        username="super_admin",
        full_name="Super Admin",
        email="admin@example.com",
        role="Admin",
        is_active=True,
    )
    db_session.add_all([mgr_active, mgr_inactive, admin_user])
    db_session.commit()

    # 2. Payroll client can retrieve managers
    res = authenticated_client.get("/api/v1/employees/managers")
    assert res.status_code == 200
    managers = res.json()
    mgr_ids = [m["id"] for m in managers]
    assert mgr_active.id in mgr_ids
    assert mgr_inactive.id not in mgr_ids
    assert admin_user.id not in mgr_ids

    # 3. Manager role cannot access manager listing (403 Forbidden)
    db_session.add(UserCredential(user_id=mgr_active.id, password_hash=hash_password("Pass123!")))
    db_session.commit()

    mgr_client = TestClient(test_app)
    login_res = mgr_client.post(
        "/api/v1/auth/login",
        json={"username": "active_mgr", "password": "Pass123!"},
    )
    assert login_res.status_code == 200
    mgr_csrf = login_res.json()["csrf_token"]
    mgr_client.headers.update({"X-CSRF-Token": mgr_csrf})

    mgr_res = mgr_client.get("/api/v1/employees/managers")
    assert mgr_res.status_code == 403


def test_create_single_employee_success(
    authenticated_client: TestClient, db_session: Session
) -> None:
    from app.db.models.audit_log import AuditLog

    mgr = User(
        username="reporting_mgr",
        full_name="Reporting Manager",
        email="reporting@example.com",
        role="Manager",
        is_active=True,
    )
    db_session.add(mgr)
    db_session.commit()

    payload = {
        "eid": "AE-1099",
        "employee_name": "Rohan Deshmukh",
        "joining_date": "2024-06-01",
        "manager_id": mgr.id,
        "is_active": True,
    }
    res = authenticated_client.post("/api/v1/employees", json=payload)
    assert res.status_code == 201
    data = res.json()
    assert data["eid"] == "AE-1099"
    assert data["employee_name"] == "Rohan Deshmukh"
    assert data["manager_id"] == mgr.id
    assert data["manager_name"] == "Reporting Manager"
    assert data["is_active"] is True

    # Check database
    emp = db_session.query(Employee).filter(Employee.eid == "AE-1099").first()
    assert emp is not None
    assert emp.employee_name == "Rohan Deshmukh"
    assert emp.manager_id == mgr.id

    # Check AuditLog
    audit = (
        db_session.query(AuditLog)
        .filter(AuditLog.action == "CREATE_EMPLOYEE", AuditLog.entity_id == emp.id)
        .first()
    )
    assert audit is not None
    assert audit.details["eid"] == "AE-1099"


def test_create_single_employee_without_manager(
    authenticated_client: TestClient, db_session: Session
) -> None:
    payload = {
        "eid": "AE-1100",
        "employee_name": "Unassigned Specialist",
        "joining_date": "2024-07-15",
        "manager_id": None,
        "is_active": True,
    }
    res = authenticated_client.post("/api/v1/employees", json=payload)
    assert res.status_code == 201
    data = res.json()
    assert data["eid"] == "AE-1100"
    assert data["manager_id"] is None
    assert data["manager_name"] is None


def test_create_single_employee_duplicate_eid_rejected(
    authenticated_client: TestClient, db_session: Session
) -> None:
    db_session.add(
        Employee(
            eid="AE-1200",
            employee_name="Existing Employee",
            joining_date=date(2024, 1, 1),
            is_active=True,
        )
    )
    db_session.commit()

    payload = {
        "eid": "ae-1200",  # Case-insensitive duplicate check
        "employee_name": "Duplicate Attempt",
        "joining_date": "2024-08-01",
    }
    res = authenticated_client.post("/api/v1/employees", json=payload)
    assert res.status_code == 409
    assert "already exists" in res.json()["error"]["message"]


def test_create_single_employee_invalid_manager_rejected(
    authenticated_client: TestClient,
) -> None:
    payload = {
        "eid": "AE-1300",
        "employee_name": "Phantom Manager Report",
        "joining_date": "2024-08-01",
        "manager_id": 99999,
    }
    res = authenticated_client.post("/api/v1/employees", json=payload)
    assert res.status_code == 404
    assert "not found" in res.json()["error"]["message"].lower()


def test_create_single_employee_forbidden_for_manager(
    test_app: FastAPI, db_session: Session
) -> None:
    mgr = User(
        username="lead_mgr",
        full_name="Lead Manager",
        email="lead@example.com",
        role="Manager",
        is_active=True,
    )
    db_session.add(mgr)
    db_session.flush()
    db_session.add(UserCredential(user_id=mgr.id, password_hash=hash_password("Pass123!")))
    db_session.commit()

    client = TestClient(test_app)
    login_res = client.post(
        "/api/v1/auth/login",
        json={"username": "lead_mgr", "password": "Pass123!"},
    )
    csrf_token = login_res.json()["csrf_token"]
    client.headers.update({"X-CSRF-Token": csrf_token})

    payload = {
        "eid": "AE-1400",
        "employee_name": "Forbidden Add",
        "joining_date": "2024-09-01",
    }
    res = client.post("/api/v1/employees", json=payload)
    assert res.status_code == 403


def test_create_single_employee_requires_csrf(test_app: FastAPI, db_session: Session) -> None:
    user = User(
        username="hr_user2",
        full_name="HR User Two",
        email="hr2@example.com",
        role="Payroll",
        is_active=True,
    )
    db_session.add(user)
    db_session.flush()
    db_session.add(UserCredential(user_id=user.id, password_hash=hash_password("Pass123!")))
    db_session.commit()

    client = TestClient(test_app)
    login_res = client.post(
        "/api/v1/auth/login",
        json={"username": "hr_user2", "password": "Pass123!"},
    )
    assert login_res.status_code == 200
    # Do NOT set X-CSRF-Token header
    payload = {
        "eid": "AE-1500",
        "employee_name": "No CSRF",
        "joining_date": "2024-09-01",
    }
    res = client.post("/api/v1/employees", json=payload)
    assert res.status_code == 403


TEMPLATE_HEADINGS = [
    "Employee ID",
    "Employee Name",
    "Employee email ID",
    "Employee Mobile No.",
    "Manager name",
    "Manager email ID",
    "Manager Mobile No.",
    "Payroll Grade",
    "Category",
    "CTC band",
    "Grade",
    "DESIGNATION",
    "DEPARTMENT",
    "JOIN DATE",
    "Separation Requested On",
    "Exit date as per Darwin",
    "No. of worked days during Qtr.",
]


def _template_workbook() -> bytes:
    """Synthetic copy of the Sheet1 layout: headings on row 2, hints and lists below."""
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Sheet1"
    ws.append([])
    ws.append(TEMPLATE_HEADINGS)
    hint = "As per list"
    ws.append(
        [hint, hint, None, None, None, None, None, "L3P/L3C", "NonManager", "Manager"]
        + ["Manager", hint, hint, hint, hint, hint, hint]
    )
    ws.append([None] * 7 + ["L4P/L4C", "Manager", "Elite", "A"])
    ws.append(
        ["AE301", "Test Employee", "employee@example.com", "9000000001", "Sheet Manager Name"]
        + ["lead@example.com", "9000000002", "M1P/M1C", "NonManager", "05-10L", None]
        + ["Engineer", "Delivery", date(2025, 1, 6), date(2026, 11, 1), date(2027, 1, 30), 60]
    )
    other = wb.create_sheet("Sheet2")
    other.append(["Qtr", "Target - Revenue"])
    wb.active = 1
    buffer = io.BytesIO()
    wb.save(buffer)
    return buffer.getvalue()


def _preview(client: TestClient, filename: str, content: bytes):
    return client.post(
        "/api/v1/imports/preview",
        files={"file": (filename, io.BytesIO(content), "application/octet-stream")},
    )


def test_import_preview_accepts_variable_pay_template(authenticated_client: TestClient) -> None:
    res = _preview(authenticated_client, "template.xlsx", _template_workbook())

    assert res.status_code == 200
    preview = res.json()
    assert preview["total_rows"] == 1
    assert preview["valid_rows"] == 1
    row = preview["rows"][0]
    assert row["row_number"] == 5
    assert row["eid"] == "AE301"
    assert row["employee_name"] == "Test Employee"
    assert row["manager"] == "Sheet Manager Name"
    assert row["manager_email"] == "lead@example.com"
    assert row["joining_date"] == "2025-01-06"
    assert row["resignation_date"] == "2026-11-01"
    assert row["exit_date"] == "2027-01-30"


def test_import_commit_links_manager_by_email_before_name(
    authenticated_client: TestClient, db_session: Session
) -> None:
    by_email = User(
        username="lead", full_name="Team Lead", email="lead@example.com", role="Manager"
    )
    same_name = User(
        username="other",
        full_name="Sheet Manager Name",
        email="other@example.com",
        role="Manager",
    )
    db_session.add_all([by_email, same_name])
    db_session.commit()
    preview = _preview(authenticated_client, "template.xlsx", _template_workbook()).json()

    res = authenticated_client.post("/api/v1/imports/commit", json={"rows": preview["rows"]})

    assert res.status_code == 200
    employee = db_session.query(Employee).filter(Employee.eid == "AE301").one()
    assert employee.manager_id == by_email.id
    assert employee.raw_manager_name == "Sheet Manager Name"


@pytest.mark.parametrize(
    ("csv_content", "message"),
    [
        ("EID,Employee Name,Manager,Manager name\nAE1,A,x,y\n", "Keep only one"),
        ("Code,Title\nAE1,A\n", "Could not find the column headings"),
    ],
)
def test_import_preview_rejects_unusable_headings(
    authenticated_client: TestClient, csv_content: str, message: str
) -> None:
    res = _preview(authenticated_client, "employees.csv", csv_content.encode())

    assert res.status_code == 400
    assert message in res.text
