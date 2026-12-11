from datetime import UTC, date, datetime
from decimal import Decimal

import pytest
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from sqlalchemy import Engine, inspect, text
from sqlalchemy.exc import DBAPIError, IntegrityError
from sqlalchemy.orm import Session

from alembic import command
from app.core.config import Settings
from app.db.base import Base
from app.db.migrate import BACKEND_DIR, upgrade_to_head
from app.db.models import (
    AuditLog,
    Employee,
    PolicyVersion,
    Quarter,
    QuarterlyGrade,
    QuarterlyGradeHistory,
    SalaryHistory,
    User,
)
from app.db.session import create_db_engine

VERSION_TABLE = "variable_pay_alembic_version"


def _user(session: Session, name: str = "alice", role: str = "Manager") -> User:
    user = User(username=name, full_name=name.title(), email=f"{name}@example.test", role=role)
    session.add(user)
    session.flush()
    return user


def _employee(session: Session, manager: User, eid: str = "AE001") -> Employee:
    employee = Employee(
        eid=eid, employee_name="Test Person", joining_date=date(2024, 4, 1), manager_id=manager.id
    )
    session.add(employee)
    session.flush()
    return employee


def _quarter(session: Session) -> Quarter:
    quarter = Quarter(
        financial_year="FY27",
        quarter="Q1",
        start_date=date(2026, 4, 1),
        end_date=date(2026, 6, 30),
        grading_start_date=date(2026, 7, 1),
        grading_end_date=date(2026, 7, 20),
        window_opened_at=datetime(2026, 7, 1, tzinfo=UTC),
    )
    session.add(quarter)
    session.flush()
    return quarter


def _grade(session: Session, grade: str = "A", reason: str | None = None) -> QuarterlyGrade:
    manager = _user(session)
    row = QuarterlyGrade(
        employee_id=_employee(session, manager).id,
        quarter_id=_quarter(session).id,
        grade=grade,
        not_payable_reason=reason,
        graded_by=manager.id,
    )
    session.add(row)
    session.flush()
    return row


def test_migration_creates_every_model_table(engine: Engine) -> None:
    tables = set(inspect(engine).get_table_names())
    assert tables == set(Base.metadata.tables) | {VERSION_TABLE}


def test_models_match_migrations_with_no_drift(engine: Engine) -> None:
    with engine.connect() as connection:
        context = MigrationContext.configure(
            connection, opts={"compare_type": True, "version_table": VERSION_TABLE}
        )
        assert compare_metadata(context, Base.metadata) == []


def test_upgrade_is_repeatable_and_downgrade_removes_everything(
    migrated_settings: Settings,
) -> None:
    upgrade_to_head(migrated_settings)  # already at head: must be a no-op
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    assert migrated_settings.database_url is not None
    config.attributes["database_url"] = migrated_settings.database_url.get_secret_value()
    command.downgrade(config, "base")
    engine = create_db_engine(migrated_settings)
    try:
        assert set(inspect(engine).get_table_names()) == {VERSION_TABLE}
    finally:
        engine.dispose()
    upgrade_to_head(migrated_settings)


def test_not_payable_requires_a_reason(session: Session) -> None:
    for reason in (None, "", "   "):
        with pytest.raises(IntegrityError), session.begin_nested():
            _grade(session, grade="Not Payable", reason=reason)
    _grade(session, grade="Not Payable", reason="On long leave")


def test_other_grades_do_not_need_a_reason(session: Session) -> None:
    assert _grade(session, grade="B").id is not None


def test_one_grade_per_employee_per_quarter(session: Session) -> None:
    first = _grade(session)
    with pytest.raises(IntegrityError), session.begin_nested():
        session.add(
            QuarterlyGrade(
                employee_id=first.employee_id,
                quarter_id=first.quarter_id,
                grade="B",
                graded_by=first.graded_by,
            )
        )
        session.flush()


def test_invalid_role_is_rejected(session: Session) -> None:
    with pytest.raises(IntegrityError), session.begin_nested():
        _user(session, "mallory", role="Superuser")


def test_invalid_grade_status_is_rejected(session: Session) -> None:
    row = _grade(session)
    with pytest.raises(IntegrityError), session.begin_nested():
        session.execute(
            text("UPDATE quarterly_grades SET status = 'Approved' WHERE id = :id"), {"id": row.id}
        )


def test_eid_is_unique(session: Session) -> None:
    manager = _user(session)
    _employee(session, manager, "AE001")
    with pytest.raises(IntegrityError), session.begin_nested():
        _employee(session, manager, "AE001")


def test_new_policy_versions_default_to_draft(session: Session) -> None:
    policy = PolicyVersion(
        version="TEST-1", effective_from=date(2026, 4, 1), created_by=_user(session).id
    )
    session.add(policy)
    session.flush()
    session.refresh(policy)
    assert policy.status == "Draft"


def test_foreign_keys_restrict_deletes_of_graded_employees(session: Session) -> None:
    row = _grade(session)
    with pytest.raises(IntegrityError), session.begin_nested():
        session.execute(text("DELETE FROM employees WHERE id = :id"), {"id": row.employee_id})


def test_money_round_trips_as_exact_decimal(session: Session) -> None:
    employee = _employee(session, _user(session))
    session.add(
        SalaryHistory(
            employee_id=employee.id,
            financial_year="FY25",
            salary_amount=Decimal("1234567.89"),
            increment_percentage=Decimal("10.50"),
            effective_date=date(2024, 4, 1),
        )
    )
    session.flush()
    row = session.query(SalaryHistory).one()
    session.refresh(row)
    assert row.salary_amount == Decimal("1234567.89")
    assert isinstance(row.salary_amount, Decimal)


def test_negative_salary_is_rejected(session: Session) -> None:
    employee = _employee(session, _user(session))
    with pytest.raises(IntegrityError), session.begin_nested():
        session.add(
            SalaryHistory(
                employee_id=employee.id,
                financial_year="FY25",
                salary_amount=Decimal("-1.00"),
                effective_date=date(2024, 4, 1),
            )
        )
        session.flush()


def test_audit_log_is_append_only(session: Session) -> None:
    session.add(AuditLog(action="employee.import", entity_type="Employee", details={"rows": 3}))
    session.commit()
    for statement in (
        "UPDATE audit_logs SET action = 'tampered'",
        "DELETE FROM audit_logs",
        "TRUNCATE audit_logs",
    ):
        with pytest.raises(DBAPIError, match="append-only"):
            session.execute(text(statement))
        session.rollback()
    assert session.query(AuditLog).one().action == "employee.import"


def test_grade_history_is_append_only(session: Session) -> None:
    grade = _grade(session)
    session.add(
        QuarterlyGradeHistory(
            quarterly_grade_id=grade.id, grade="A", status="Draft", changed_by=grade.graded_by
        )
    )
    session.commit()
    for statement in (
        "UPDATE quarterly_grade_history SET grade = 'D'",
        "DELETE FROM quarterly_grade_history",
    ):
        with pytest.raises(DBAPIError, match="append-only"):
            session.execute(text(statement))
        session.rollback()
