"""Manager dashboard: a manager's own team status, pending work and quarter trend."""

from datetime import date
from typing import Literal

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app.core.errors import ForbiddenError, NotFoundError
from app.core.pagination import resolve_page
from app.db.models.employee import Employee
from app.db.models.grade import QuarterlyGrade
from app.db.models.quarter import Quarter
from app.db.models.user import User
from app.schemas.dashboard import GradeDistribution
from app.schemas.manager_dashboard import (
    ManagerDashboardResponse,
    ManagerTeamStatus,
    PendingEmployeeItem,
    PendingEmployeeListResponse,
    QuarterOption,
    QuarterTrendItem,
)
from app.services.dashboard_service import get_quarter_windows
from app.services.grading_service import to_quarter_response
from app.services.grading_stats import get_grade_counts, get_team_status_counts

TREND_QUARTERS = 4
PendingStatusFilter = Literal["all", "draft", "not_started"]


def _require_manager(user: User) -> None:
    if user.role != "Manager":
        raise ForbiddenError("The team dashboard is only available to Manager accounts.")


def _resolve_quarter(db: Session, quarter_id: int | None) -> Quarter | None:
    if quarter_id is not None:
        quarter = db.scalar(select(Quarter).where(Quarter.id == quarter_id))
        if not quarter:
            raise NotFoundError(f"Quarter with ID {quarter_id} not found.")
        return quarter
    return db.scalar(
        select(Quarter).where(Quarter.is_active.is_(True)).order_by(Quarter.id.desc()).limit(1)
    ) or db.scalar(select(Quarter).order_by(Quarter.id.desc()).limit(1))


def _window_status(quarter: Quarter, today: date) -> str:
    if today < quarter.grading_start_date:
        return "Upcoming"
    if today <= quarter.grading_end_date:
        return "Open"
    return "Closed"


def _distribution(counts: dict[str, int]) -> GradeDistribution:
    return GradeDistribution(
        grade_a=counts.get("A", 0),
        grade_b=counts.get("B", 0),
        grade_c=counts.get("C", 0),
        grade_d=counts.get("D", 0),
        not_payable=counts.get("NP", 0),
    )


def _pct(part: int, whole: int) -> float:
    return round(part / whole * 100, 1) if whole else 0.0


def get_manager_dashboard(
    db: Session, user: User, quarter_id: int | None = None
) -> ManagerDashboardResponse:
    _require_manager(user)
    today = date.today()
    quarter = _resolve_quarter(db, quarter_id)

    all_quarters = db.scalars(select(Quarter).order_by(Quarter.start_date.desc())).all()
    response = ManagerDashboardResponse(
        manager_name=user.full_name or user.username,
        available_quarters=[
            QuarterOption(
                id=q.id,
                label=f"{q.financial_year} {q.quarter}",
                status=_window_status(q, today),
                is_active=q.is_active,
            )
            for q in all_quarters
        ],
        quarter_windows=get_quarter_windows(db, today),
    )

    status = get_team_status_counts(db, quarter.id if quarter else None, user.id)
    counts = get_grade_counts(db, quarter.id, manager_id=user.id) if quarter else {}
    response.grade_distribution = _distribution(counts)
    response.team = ManagerTeamStatus(
        total=status.total,
        submitted=status.submitted,
        draft=status.draft,
        not_started=status.not_started,
        not_payable=counts.get("NP", 0),
        completion_percentage=_pct(status.submitted, status.total),
    )
    if quarter is None:
        return response

    response.quarter = to_quarter_response(quarter, today)

    # Trend: the selected quarter and the three before it, oldest first. Team size is the
    # manager's *current* active team (membership history is not tracked).
    trend_quarters = db.scalars(
        select(Quarter)
        .where(Quarter.start_date <= quarter.start_date)
        .order_by(Quarter.start_date.desc())
        .limit(TREND_QUARTERS)
    ).all()
    for q in reversed(trend_quarters):
        q_status = get_team_status_counts(db, q.id, user.id)
        response.trend.append(
            QuarterTrendItem(
                quarter_id=q.id,
                label=f"{q.financial_year} {q.quarter}",
                total=q_status.total,
                submitted=q_status.submitted,
                completion_percentage=_pct(q_status.submitted, q_status.total),
                grade_distribution=_distribution(get_grade_counts(db, q.id, manager_id=user.id)),
            )
        )
    return response


def list_pending_employees(
    db: Session,
    user: User,
    quarter_id: int | None = None,
    status: PendingStatusFilter = "all",
    page: int = 1,
    page_size: int = 10,
) -> PendingEmployeeListResponse:
    """Active direct reports whose grade for the quarter is not yet submitted."""
    _require_manager(user)
    quarter = _resolve_quarter(db, quarter_id)

    conditions = [Employee.manager_id == user.id, Employee.is_active.is_(True)]
    join_on = and_(
        QuarterlyGrade.employee_id == Employee.id,
        QuarterlyGrade.quarter_id == (quarter.id if quarter else -1),
    )
    if status == "draft":
        conditions.append(QuarterlyGrade.status == "Draft")
    elif status == "not_started":
        conditions.append(QuarterlyGrade.id.is_(None))
    else:
        conditions.append(or_(QuarterlyGrade.id.is_(None), QuarterlyGrade.status != "Submitted"))

    total = (
        db.scalar(
            select(func.count(Employee.id))
            .select_from(Employee)
            .outerjoin(QuarterlyGrade, join_on)
            .where(*conditions)
        )
        or 0
    )
    window = resolve_page(total, page, page_size)
    rows = db.execute(
        select(Employee, QuarterlyGrade.status, QuarterlyGrade.grade)
        .outerjoin(QuarterlyGrade, join_on)
        .where(*conditions)
        .order_by(Employee.eid.asc())
        .offset(window.offset)
        .limit(window.page_size)
    ).all()

    return PendingEmployeeListResponse(
        items=[
            PendingEmployeeItem(
                employee_id=emp.id,
                eid=emp.eid,
                employee_name=emp.employee_name,
                joining_date=emp.joining_date,
                status="Draft" if grade_status == "Draft" else "Not Started",
                draft_grade=grade,
            )
            for emp, grade_status, grade in rows
        ],
        total=total,
        page=window.page,
        page_size=window.page_size,
        total_pages=window.total_pages,
    )
