from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from threading import Barrier

from sqlalchemy import Engine, select
from sqlalchemy.orm import Session

from app.core.errors import ConflictError
from app.db.models import AuditLog, Employee, Quarter, QuarterlyGrade, QuarterlyGradeHistory, User
from app.schemas.grading import GradeReopenRequest
from app.services.grading_service import reopen_employee_grade
from app.services.quarter_service import business_today
from app.tests.helpers import open_window


def test_concurrent_reopen_requests_create_one_audit_event(
    engine: Engine, session: Session
) -> None:
    today = business_today()
    manager = User(
        username="manager", full_name="Test Manager", email="manager@example.test", role="Manager"
    )
    payroll = User(
        username="payroll", full_name="Test Payroll", email="payroll@example.test", role="Payroll"
    )
    quarter = open_window(
        Quarter(financial_year="FY25", quarter="Q1", start_date=today, end_date=today),
        today,
        today + timedelta(days=2),
    )
    session.add_all([manager, payroll, quarter])
    session.flush()

    employee = Employee(
        eid="TEST01", employee_name="Test employee", joining_date=today, manager_id=manager.id
    )
    session.add(employee)
    session.flush()
    grade = QuarterlyGrade(
        employee_id=employee.id,
        quarter_id=quarter.id,
        grade="Grade A",
        graded_by=manager.id,
        graded_at=datetime.now(UTC),
        status="Submitted",
    )
    session.add(grade)
    session.flush()
    quarter_id, employee_id, payroll_id, grade_id = quarter.id, employee.id, payroll.id, grade.id
    request = GradeReopenRequest(revision=grade.revision, comment="Please confirm the rating.")
    session.commit()

    ready = Barrier(2)

    def reopen() -> str:
        with Session(engine) as db:
            actor = db.get(User, payroll_id)
            assert actor is not None
            ready.wait(timeout=10)
            try:
                return reopen_employee_grade(db, actor, quarter_id, employee_id, request).status
            except ConflictError:
                return "Conflict"

    with ThreadPoolExecutor(max_workers=2) as pool:
        first = pool.submit(reopen)
        second = pool.submit(reopen)
        assert sorted([first.result(timeout=15), second.result(timeout=15)]) == [
            "Conflict",
            "Reopened",
        ]

    history = session.scalars(
        select(QuarterlyGradeHistory).where(QuarterlyGradeHistory.quarterly_grade_id == grade_id)
    ).one()
    audit = session.scalars(select(AuditLog).where(AuditLog.action == "grading_reopened")).one()
    assert history.reopen_comment == request.comment
    assert audit.details is not None
    assert audit.details["history_id"] == history.id
