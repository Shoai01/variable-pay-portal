from sqlalchemy import Float, Numeric

import app.db.models  # noqa: F401
from app.db.base import Base

EXPECTED_TABLES = {
    "users",
    "employees",
    "quarters",
    "quarterly_grades",
    "quarterly_grade_history",
    "salary_history",
    "policy_versions",
    "grade_rules",
    "company_performance",
    "payout_calculations",
    "audit_logs",
    "auth_sessions",
    "user_credentials",
    "user_action_tokens",
    "login_failures",
    "external_identities",
    "sso_link_invitations",
    "oidc_flows",
}


def test_all_expected_tables_are_registered() -> None:
    assert set(Base.metadata.tables) == EXPECTED_TABLES


def test_no_float_columns_anywhere() -> None:
    floats = [
        f"{table.name}.{column.name}"
        for table in Base.metadata.tables.values()
        for column in table.columns
        if isinstance(column.type, Float)
    ]
    assert floats == []


def test_money_and_factor_columns_are_numeric() -> None:
    money_like = ("amount", "percentage", "factor")
    for table in Base.metadata.tables.values():
        for column in table.columns:
            if any(part in column.name for part in money_like):
                assert isinstance(column.type, Numeric), f"{table.name}.{column.name}"


def test_no_foreign_key_cascades_deletes() -> None:
    """History must never be silently removed by deleting a parent row."""
    for table in Base.metadata.tables.values():
        for fk in table.foreign_keys:
            assert fk.ondelete == "RESTRICT", f"{table.name}.{fk.parent.name}"


def test_constraint_names_fit_postgres_identifier_limit() -> None:
    for table in Base.metadata.tables.values():
        for constraint in table.constraints:
            if constraint.name is not None:
                assert len(str(constraint.name)) <= 63, constraint.name
