"""Shared test helpers for the Payroll-controlled grading window."""

from datetime import UTC, date, datetime, timedelta

from sqlalchemy.orm import Session

from app.db.models.quarter import Quarter
from app.services.quarter_service import (
    business_today,
    ensure_default_quarters,
    resolve_default_quarter,
)


def open_window(quarter: Quarter, start: date, end: date) -> Quarter:
    quarter.grading_start_date = start
    quarter.grading_end_date = end
    quarter.window_opened_at = datetime.now(UTC)
    quarter.window_closed_at = None
    return quarter


def open_current_window(db: Session, days: int = 20) -> Quarter:
    """Seed the default quarters and open a window on today's quarter, as Payroll would."""
    ensure_default_quarters(db)
    today = business_today()
    quarter = resolve_default_quarter(db, today)
    assert quarter is not None
    open_window(quarter, today, today + timedelta(days=days - 1))
    db.commit()
    return quarter
