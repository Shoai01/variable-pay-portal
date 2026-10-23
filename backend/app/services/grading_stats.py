"""Single source of truth for grading-progress numbers.

The dashboard, deadline alerts and reminder lists all derive "total / submitted /
pending" from here so they can never disagree. Rules:

* Only *active* employees count, both in the total and in submitted grades.
* A grade only counts as done once its status is ``Submitted`` (drafts are pending).
* Employees without a manager are reported under an "Unassigned" bucket so that
  the per-manager rows always add up to the overall total.
"""

from dataclasses import dataclass

from sqlalchemy import and_, func, select
from sqlalchemy.orm import Session

from app.db.models.employee import Employee
from app.db.models.grade import QuarterlyGrade
from app.db.models.user import User

UNASSIGNED_LABEL = "Unassigned"


@dataclass(frozen=True)
class ManagerGradingStats:
    manager_id: int | None
    manager_name: str
    manager_email: str | None
    manager_role: str | None
    manager_is_active: bool
    total: int
    submitted: int

    @property
    def pending(self) -> int:
        return max(0, self.total - self.submitted)

    @property
    def completion_percentage(self) -> float:
        return round(self.submitted / self.total * 100, 1) if self.total else 0.0


def grade_bucket(value: str | None) -> str | None:
    """Normalise a stored grade ("A" or "Grade A") to "A" | "B" | "C" | "D" | "NP"."""
    if not value:
        return None
    key = value.strip().upper().removeprefix("GRADE").strip()
    if key == "NOT PAYABLE":
        return "NP"
    return key if key in {"A", "B", "C", "D"} else None


def get_manager_grading_stats(
    db: Session,
    quarter_id: int | None,
    manager_id: int | None = None,
) -> list[ManagerGradingStats]:
    """Per-manager totals for active employees; at most 3 queries regardless of team count.

    ``manager_id`` restricts the result to one manager's team. Teams are sorted by
    name with the "Unassigned" bucket last.
    """
    totals_query = (
        select(Employee.manager_id, func.count(Employee.id))
        .where(Employee.is_active.is_(True))
        .group_by(Employee.manager_id)
    )
    if manager_id is not None:
        totals_query = totals_query.where(Employee.manager_id == manager_id)
    totals: dict[int | None, int] = {mid: n for mid, n in db.execute(totals_query).all()}

    submitted: dict[int | None, int] = {}
    if quarter_id is not None and totals:
        submitted_query = (
            select(Employee.manager_id, func.count(QuarterlyGrade.id))
            .join(Employee, QuarterlyGrade.employee_id == Employee.id)
            .where(
                QuarterlyGrade.quarter_id == quarter_id,
                QuarterlyGrade.status == "Submitted",
                Employee.is_active.is_(True),
            )
            .group_by(Employee.manager_id)
        )
        if manager_id is not None:
            submitted_query = submitted_query.where(Employee.manager_id == manager_id)
        submitted = {mid: n for mid, n in db.execute(submitted_query).all()}

    manager_ids = [mid for mid in totals if mid is not None]
    users = (
        {u.id: u for u in db.scalars(select(User).where(User.id.in_(manager_ids))).all()}
        if manager_ids
        else {}
    )

    rows: list[ManagerGradingStats] = []
    for mid, total in totals.items():
        user = users.get(mid) if mid is not None else None
        rows.append(
            ManagerGradingStats(
                manager_id=mid,
                manager_name=(user.full_name or user.username) if user else UNASSIGNED_LABEL,
                manager_email=user.email if user else None,
                manager_role=user.role if user else None,
                manager_is_active=user.is_active if user else False,
                total=total,
                submitted=submitted.get(mid, 0),
            )
        )

    rows.sort(key=lambda r: (r.manager_id is None, r.manager_name.lower()))
    return rows


def get_grade_counts(
    db: Session,
    quarter_id: int,
    manager_id: int | None = None,
) -> dict[str, int]:
    """Submitted grades for active employees, bucketed as A/B/C/D/NP (unknown grades omitted)."""
    query = (
        select(QuarterlyGrade.grade, func.count(QuarterlyGrade.id))
        .join(Employee, QuarterlyGrade.employee_id == Employee.id)
        .where(
            QuarterlyGrade.quarter_id == quarter_id,
            QuarterlyGrade.status == "Submitted",
            Employee.is_active.is_(True),
        )
        .group_by(QuarterlyGrade.grade)
    )
    if manager_id is not None:
        query = query.where(Employee.manager_id == manager_id)

    counts: dict[str, int] = {}
    for grade, n in db.execute(query).all():
        bucket = grade_bucket(grade)
        if bucket:
            counts[bucket] = counts.get(bucket, 0) + n
    return counts


@dataclass(frozen=True)
class TeamStatusCounts:
    submitted: int
    draft: int
    not_started: int

    @property
    def total(self) -> int:
        return self.submitted + self.draft + self.not_started


def get_team_status_counts(
    db: Session,
    quarter_id: int | None,
    manager_id: int,
) -> TeamStatusCounts:
    """Submitted / draft / not-started split of one manager's active team (single query)."""
    if quarter_id is None:
        total = db.scalar(
            select(func.count(Employee.id)).where(
                Employee.manager_id == manager_id, Employee.is_active.is_(True)
            )
        )
        return TeamStatusCounts(submitted=0, draft=0, not_started=total or 0)

    rows = db.execute(
        select(QuarterlyGrade.status, func.count(Employee.id))
        .select_from(Employee)
        .outerjoin(
            QuarterlyGrade,
            and_(
                QuarterlyGrade.employee_id == Employee.id,
                QuarterlyGrade.quarter_id == quarter_id,
            ),
        )
        .where(Employee.manager_id == manager_id, Employee.is_active.is_(True))
        .group_by(QuarterlyGrade.status)
    ).all()
    by_status: dict[str | None, int] = {status: n for status, n in rows}
    return TeamStatusCounts(
        submitted=by_status.get("Submitted", 0),
        draft=by_status.get("Draft", 0),
        not_started=by_status.get(None, 0),
    )
