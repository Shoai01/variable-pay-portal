"""Quarters and their Payroll-controlled grading windows.

This is the single source of truth for "today", for which quarter is current, and for whether
a grading window is open. Every other service and the reminder job must go through it so the
dashboard, the grading sheet, notifications and the save endpoint can never disagree.

Window lifecycle for a quarter:
    Upcoming    the quarter has not started; no window can be opened.
    Not Opened  the quarter has started but Payroll has not opened a grading window.
    Scheduled   Payroll opened a window that starts in the future.
    Open        today is inside the window; Managers can grade.
    Closed      the window has ended, or Payroll closed it early.
"""

from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import BadRequestError, ConflictError, ForbiddenError, NotFoundError
from app.db.models.audit_log import AuditLog
from app.db.models.quarter import Quarter
from app.db.models.user import User
from app.schemas.grading import (
    DEFAULT_WINDOW_DAYS,
    GradingWindowResponse,
    OpenWindowRequest,
    QuarterResponse,
)
from app.services.grading_stats import get_manager_grading_stats

MAX_WINDOW_DAYS = 90
MAX_START_AHEAD_DAYS = 365
# Arbitrary application-wide key for the PostgreSQL advisory lock that serialises window changes.
WINDOW_CHANGE_LOCK_KEY = 726_001
WINDOW_MANAGER_ROLES = ("Payroll",)
FIRST_SEEDED_FINANCIAL_YEAR_START = 2026  # The portal starts at FY27; no earlier data exists.


def business_today() -> date:
    """Today's date in the configured business time zone (not the server's local zone)."""
    return datetime.now(ZoneInfo(get_settings().business_timezone)).date()


def window_status(quarter: Quarter, today: date) -> str:
    # A quarter that has not started never has a usable window, whatever its row says.
    if today < quarter.start_date:
        return "Upcoming"
    if quarter.window_opened_at is None or quarter.grading_start_date is None:
        return "Not Opened"
    if quarter.window_closed_at is not None:
        return "Closed"
    if today < quarter.grading_start_date:
        return "Scheduled"
    if today <= (quarter.grading_end_date or quarter.grading_start_date):
        return "Open"
    return "Closed"


def is_window_open(quarter: Quarter, today: date) -> bool:
    return window_status(quarter, today) == "Open"


def days_remaining(quarter: Quarter, today: date) -> int | None:
    """Whole days left including today, so the closing day still shows 1 day left."""
    if not is_window_open(quarter, today) or quarter.grading_end_date is None:
        return None
    return (quarter.grading_end_date - today).days + 1


def is_current_quarter(quarter: Quarter, today: date) -> bool:
    return quarter.start_date <= today <= quarter.end_date


def get_open_quarters(db: Session, today: date) -> list[Quarter]:
    """Quarters whose grading window is open today, soonest closing first."""
    return list(
        db.scalars(
            select(Quarter)
            .where(
                Quarter.window_opened_at.is_not(None),
                Quarter.window_closed_at.is_(None),
                Quarter.start_date <= today,
                Quarter.grading_start_date <= today,
                today <= Quarter.grading_end_date,
            )
            .order_by(Quarter.grading_end_date.asc(), Quarter.start_date.desc())
        ).all()
    )


def get_pending_window_quarters(db: Session, today: date) -> list[Quarter]:
    """Quarters whose window is open or scheduled to open (what Managers must be told about)."""
    return list(
        db.scalars(
            select(Quarter)
            .where(
                Quarter.window_opened_at.is_not(None),
                Quarter.window_closed_at.is_(None),
                Quarter.start_date <= today,
                today <= Quarter.grading_end_date,
            )
            .order_by(Quarter.grading_start_date.asc(), Quarter.start_date.desc())
        ).all()
    )


def resolve_default_quarter(db: Session, today: date) -> Quarter | None:
    """The quarter to show when none is chosen.

    Order: the quarter with an open grading window, then the quarter containing today, then
    the latest quarter that has started, then the earliest quarter on record.
    """
    open_quarters = get_open_quarters(db, today)
    if open_quarters:
        return open_quarters[0]
    return (
        db.scalar(
            select(Quarter)
            .where(Quarter.start_date <= today, today <= Quarter.end_date)
            .order_by(Quarter.start_date.desc())
            .limit(1)
        )
        or db.scalar(
            select(Quarter)
            .where(Quarter.start_date <= today)
            .order_by(Quarter.start_date.desc())
            .limit(1)
        )
        or db.scalar(select(Quarter).order_by(Quarter.start_date.asc()).limit(1))
    )


def resolve_quarter(db: Session, quarter_id: int | None, today: date) -> Quarter | None:
    """An explicitly requested quarter (404 if missing) or the default quarter."""
    if quarter_id is None:
        return resolve_default_quarter(db, today)
    quarter = db.scalar(select(Quarter).where(Quarter.id == quarter_id))
    if quarter is None:
        raise NotFoundError(f"Quarter with ID {quarter_id} not found.")
    return quarter


def _financial_year_quarters(start_year: int) -> list[Quarter]:
    """Indian financial year: Q1 starts 1 April of ``start_year``; FY label uses the end year."""
    label = f"FY{(start_year + 1) % 100:02d}"
    bounds = [
        ("Q1", date(start_year, 4, 1), date(start_year, 6, 30)),
        ("Q2", date(start_year, 7, 1), date(start_year, 9, 30)),
        ("Q3", date(start_year, 10, 1), date(start_year, 12, 31)),
        ("Q4", date(start_year + 1, 1, 1), date(start_year + 1, 3, 31)),
    ]
    return [
        Quarter(financial_year=label, quarter=q, start_date=start, end_date=end)
        for q, start, end in bounds
    ]


def ensure_default_quarters(db: Session) -> None:
    """Create any missing quarters from FY27 to next financial year. No window is pre-opened."""
    today = business_today()
    current_start_year = today.year if today.month >= 4 else today.year - 1
    first_year = min(FIRST_SEEDED_FINANCIAL_YEAR_START, current_start_year)
    existing = {(fy, q) for fy, q in db.execute(select(Quarter.financial_year, Quarter.quarter))}

    missing = [
        quarter
        for start_year in range(first_year, current_start_year + 2)
        for quarter in _financial_year_quarters(start_year)
        if (quarter.financial_year, quarter.quarter) not in existing
    ]
    if missing:
        db.add_all(missing)
        try:
            db.commit()
        except IntegrityError:
            # A concurrent request created the same quarters first; theirs are just as good.
            db.rollback()


def to_quarter_response(quarter: Quarter, today: date | None = None) -> QuarterResponse:
    today = today or business_today()
    status = window_status(quarter, today)
    return QuarterResponse(
        id=quarter.id,
        financial_year=quarter.financial_year,
        quarter=quarter.quarter,
        start_date=quarter.start_date,
        end_date=quarter.end_date,
        grading_start_date=quarter.grading_start_date,
        grading_end_date=quarter.grading_end_date,
        window_opened_at=quarter.window_opened_at,
        window_closed_at=quarter.window_closed_at,
        today=today,
        is_current=is_current_quarter(quarter, today),
        is_window_open=status == "Open",
        days_remaining=days_remaining(quarter, today),
        status=status,  # type: ignore[arg-type]
        is_future=today < quarter.start_date,
    )


def list_quarters(db: Session) -> list[QuarterResponse]:
    ensure_default_quarters(db)
    today = business_today()
    quarters = db.scalars(select(Quarter).order_by(Quarter.start_date.asc())).all()
    return [to_quarter_response(q, today) for q in quarters]


def _require_window_manager(user: User) -> None:
    if user.role not in WINDOW_MANAGER_ROLES:
        raise ForbiddenError("Only Payroll can manage grading windows.")


def _lock_window_changes(db: Session) -> None:
    """Serialise window changes so two Payroll users cannot both pass the "only one open
    window" check. The lock is held until this transaction commits or rolls back.
    SQLite (tests) has a single writer already, so it needs no lock."""
    if db.get_bind().dialect.name == "postgresql":
        db.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": WINDOW_CHANGE_LOCK_KEY})


def _count_managers_to_notify(db: Session, quarter: Quarter) -> int:
    return sum(
        1
        for team in get_manager_grading_stats(db, quarter.id)
        if team.manager_id is not None
        and team.manager_is_active
        and team.manager_role == "Manager"
        and team.pending > 0
    )


def open_grading_window(
    db: Session,
    user: User,
    quarter_id: int,
    request: OpenWindowRequest,
) -> GradingWindowResponse:
    """Open (or re-date) a quarter's grading window (Payroll only). Managers are alerted from now.

    Without dates the window starts today and runs ``DEFAULT_WINDOW_DAYS`` calendar days,
    counting both the first and last day.
    """
    _require_window_manager(user)
    ensure_default_quarters(db)
    _lock_window_changes(db)
    quarter = db.scalar(select(Quarter).where(Quarter.id == quarter_id).with_for_update())
    if quarter is None:
        raise NotFoundError(f"Quarter with ID {quarter_id} not found.")

    today = business_today()
    if today < quarter.start_date:
        raise BadRequestError(
            f"{quarter.financial_year} {quarter.quarter} starts on "
            f"{quarter.start_date.strftime('%d-%b-%Y')}; its grading window cannot be opened yet."
        )

    previous_status = window_status(quarter, today)
    already_open = previous_status == "Open"
    is_update = previous_status in ("Open", "Scheduled")
    # Changing an open or scheduled window keeps its start unless a new one is sent.
    start = request.start_date or (
        quarter.grading_start_date if is_update and quarter.grading_start_date else today
    )
    end = request.end_date or start + timedelta(days=DEFAULT_WINDOW_DAYS - 1)

    # An open window keeps its original start; anything else must not begin in the past.
    keeps_start = already_open and start == quarter.grading_start_date
    if start < today and not keeps_start:
        raise BadRequestError("The grading window cannot start in the past.")
    if start > today + timedelta(days=MAX_START_AHEAD_DAYS):
        raise BadRequestError("The grading window cannot start more than a year ahead.")
    if end < start:
        raise BadRequestError("The grading window end date cannot be before its start date.")
    if end < today:
        raise BadRequestError("The grading window end date cannot be in the past.")
    if (end - start).days + 1 > MAX_WINDOW_DAYS:
        raise BadRequestError(f"A grading window cannot be longer than {MAX_WINDOW_DAYS} days.")

    clashing = [q for q in get_pending_window_quarters(db, today) if q.id != quarter.id]
    if clashing:
        other = clashing[0]
        state = "open" if is_window_open(other, today) else "scheduled"
        raise ConflictError(
            f"The grading window for {other.financial_year} {other.quarter} is still {state}. "
            "Close it before opening another."
        )

    quarter.grading_start_date = start
    quarter.grading_end_date = end
    quarter.window_opened_at = datetime.now(UTC)
    quarter.window_opened_by = user.id
    quarter.window_closed_at = None
    db.flush()

    managers_notified = _count_managers_to_notify(db, quarter)
    label = f"{quarter.financial_year} {quarter.quarter}"
    db.add(
        AuditLog(
            user_id=user.id,
            action="grading_window_updated" if is_update else "grading_window_opened",
            entity_type="Quarter",
            entity_id=quarter.id,
            details={
                "financial_year": quarter.financial_year,
                "quarter": quarter.quarter,
                "grading_start_date": start.isoformat(),
                "grading_end_date": end.isoformat(),
                "previous_status": previous_status,
                "managers_notified": managers_notified,
            },
        )
    )
    db.commit()

    verb = "updated" if is_update else "opened"
    plural = "" if managers_notified == 1 else "s"
    return GradingWindowResponse(
        quarter=to_quarter_response(quarter, today),
        managers_notified=managers_notified,
        message=(
            f"Grading window {verb} for {label}: {start.strftime('%d-%b-%Y')} to "
            f"{end.strftime('%d-%b-%Y')}. {managers_notified} manager{plural} "
            "with pending grades will be notified."
        ),
    )


def close_grading_window(db: Session, user: User, quarter_id: int) -> GradingWindowResponse:
    """Close an open or scheduled window immediately. Submitted grades are kept."""
    _require_window_manager(user)
    quarter = db.scalar(select(Quarter).where(Quarter.id == quarter_id).with_for_update())
    if quarter is None:
        raise NotFoundError(f"Quarter with ID {quarter_id} not found.")

    today = business_today()
    previous_status = window_status(quarter, today)
    if previous_status not in ("Open", "Scheduled"):
        raise BadRequestError("Only an open or scheduled grading window can be closed.")

    quarter.window_closed_at = datetime.now(UTC)
    db.add(
        AuditLog(
            user_id=user.id,
            action="grading_window_closed",
            entity_type="Quarter",
            entity_id=quarter.id,
            details={
                "financial_year": quarter.financial_year,
                "quarter": quarter.quarter,
                "previous_status": previous_status,
            },
        )
    )
    db.commit()
    return GradingWindowResponse(
        quarter=to_quarter_response(quarter, today),
        managers_notified=0,
        message=f"Grading window closed for {quarter.financial_year} {quarter.quarter}.",
    )
