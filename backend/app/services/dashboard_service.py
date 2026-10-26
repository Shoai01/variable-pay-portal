from datetime import date, datetime

from sqlalchemy import and_, func, select
from sqlalchemy.orm import Session

from app.core.errors import ForbiddenError, NotFoundError
from app.db.models.audit_log import AuditLog
from app.db.models.employee import Employee
from app.db.models.grade import QuarterlyGrade
from app.db.models.policy import PolicyVersion
from app.db.models.quarter import Quarter
from app.db.models.user import User
from app.schemas.dashboard import (
    ActiveQuarterSummary,
    AuditActivityItem,
    DashboardSummaryResponse,
    GradeDistribution,
    ManagerDrillDownEmployee,
    ManagerDrillDownResponse,
    ManagerProgressItem,
    QuarterWindowItem,
)
from app.services.grading_stats import (
    get_grade_counts,
    get_manager_grading_stats,
    grade_bucket,
)
from app.services.quarter_service import (
    business_today,
    days_remaining,
    is_window_open,
    resolve_default_quarter,
    window_status,
)


def get_quarter_windows(db: Session, today: date) -> list[QuarterWindowItem]:
    """Grading windows of the four most recent quarters that have started, oldest first."""
    quarters = db.scalars(
        select(Quarter)
        .where(Quarter.start_date <= today)
        .order_by(Quarter.start_date.desc())
        .limit(4)
    ).all()
    windows: list[QuarterWindowItem] = []
    for q in reversed(quarters):
        if q.grading_start_date and q.grading_end_date:
            start_str = q.grading_start_date.strftime("%d %b %Y")
            end_str = q.grading_end_date.strftime("%d %b %Y")
            period_label = f"{start_str} - {end_str}"
        else:
            period_label = "Not opened by Payroll"
        windows.append(
            QuarterWindowItem(
                quarter_name=f"{q.financial_year} {q.quarter} Grading Window",
                period_label=period_label,
                status=window_status(q, today),
            )
        )
    return windows


def get_dashboard_summary(db: Session, user: User) -> DashboardSummaryResponse:
    if user.role not in ("Manager", "Payroll"):
        raise ForbiddenError("The grading dashboard is available to Payroll and Managers only.")
    today = business_today()

    # 1. Current quarter & its grading window
    quarter = resolve_default_quarter(db, today)
    quarter_summary: ActiveQuarterSummary | None = None
    if quarter:
        quarter_summary = ActiveQuarterSummary(
            id=quarter.id,
            financial_year=quarter.financial_year,
            quarter=quarter.quarter,
            start_date=quarter.start_date,
            end_date=quarter.end_date,
            grading_start_date=quarter.grading_start_date,
            grading_end_date=quarter.grading_end_date,
            is_grading_open=is_window_open(quarter, today),
            days_remaining=days_remaining(quarter, today),
            window_status=window_status(quarter, today),
        )

    # 2-4. Totals, grade distribution and manager-wise status, all from one shared source
    # so the cards, charts and table always agree.
    is_manager = user.role == "Manager"
    team_stats = get_manager_grading_stats(
        db,
        quarter.id if quarter else None,
        manager_id=user.id if is_manager else None,
    )
    total_employees = sum(t.total for t in team_stats)
    graded_count = sum(t.submitted for t in team_stats)
    pending_count = max(0, total_employees - graded_count)
    completion_pct = (
        round((graded_count / total_employees) * 100, 1) if total_employees > 0 else 0.0
    )
    pending_pct = round((pending_count / total_employees) * 100, 1) if total_employees > 0 else 0.0

    grade_dist = GradeDistribution()
    not_payable_count = 0
    if quarter:
        counts = get_grade_counts(db, quarter.id, manager_id=user.id if is_manager else None)
        grade_dist = GradeDistribution(
            grade_a=counts.get("A", 0),
            grade_b=counts.get("B", 0),
            grade_c=counts.get("C", 0),
            grade_d=counts.get("D", 0),
            not_payable=counts.get("NP", 0),
        )
        not_payable_count = grade_dist.not_payable

    # Fetch last reminded timestamps for candidate managers
    candidate_mids = [user.id] if is_manager else [t.manager_id for t in team_stats if t.manager_id is not None]
    last_reminded: dict[int, datetime] = {}
    if candidate_mids:
        last_reminded = {
            entity_id: created_at
            for entity_id, created_at in db.execute(
                select(AuditLog.entity_id, func.max(AuditLog.created_at))
                .where(
                    AuditLog.action.in_(["grading_reminder_sent", "automated_reminder_dispatched"]),
                    AuditLog.entity_id.in_(candidate_mids),
                )
                .group_by(AuditLog.entity_id)
            ).all()
            if entity_id is not None
        }

    if is_manager:
        # A manager's own row, even when they have no assigned employees yet.
        manager_items = [
            ManagerProgressItem(
                manager_id=user.id,
                manager_name=user.full_name or user.username,
                total_employees=total_employees,
                graded=graded_count,
                pending=pending_count,
                completion_percentage=completion_pct,
                last_reminded_at=last_reminded.get(user.id),
            )
        ]
    else:
        manager_items = [
            ManagerProgressItem(
                manager_id=t.manager_id,
                manager_name=t.manager_name,
                total_employees=t.total,
                graded=t.submitted,
                pending=t.pending,
                completion_percentage=t.completion_percentage,
                last_reminded_at=last_reminded.get(t.manager_id) if t.manager_id is not None else None,
            )
            for t in team_stats
        ]

    # 5. Important Dates / Quarter Windows
    quarter_windows = get_quarter_windows(db, today)

    # 6. Active Policy Version
    active_policy = db.scalar(
        select(PolicyVersion.version)
        .where(PolicyVersion.status == "Active")
        .order_by(PolicyVersion.id.desc())
        .limit(1)
    )

    # 7. Recent Activity
    act_query = select(AuditLog).where(AuditLog.user_id == user.id)
    recent_logs = db.scalars(act_query.order_by(AuditLog.id.desc()).limit(5)).all()

    activity_items = [
        AuditActivityItem(
            id=log.id,
            action=log.action,
            entity_type=log.entity_type,
            created_at=log.created_at,
        )
        for log in recent_logs
    ]

    return DashboardSummaryResponse(
        role=user.role,
        user_full_name=user.full_name,
        total_employees=total_employees,
        active_quarter=quarter_summary,
        graded_count=graded_count,
        pending_grade_count=pending_count,
        not_payable_count=not_payable_count,
        completion_percentage=completion_pct,
        pending_percentage=pending_pct,
        active_policy_version=active_policy,
        grade_distribution=grade_dist,
        manager_progress=manager_items,
        quarter_windows=quarter_windows,
        recent_activity=activity_items,
    )


def get_manager_drilldown(
    db: Session,
    user: User,
    manager_id: int,
    quarter_id: int | None = None,
) -> ManagerDrillDownResponse:
    """Detailed direct-report evaluation status for a specific manager (or unassigned pool if manager_id=0)."""
    # 1. Authorization check
    if user.role == "Manager":
        if manager_id != user.id:
            raise ForbiddenError("You are not authorized to view another manager's direct reports.")
    elif user.role != "Payroll":
        raise ForbiddenError("You are not authorized to view manager drill-down details.")

    # 2. Resolve manager entity
    if manager_id == 0:
        if user.role != "Payroll":
            raise ForbiddenError("You are not authorized to view unassigned employees.")
        manager_name = "Unassigned"
        manager_email = None
        resolved_mid = None
    else:
        mgr = db.scalar(select(User).where(User.id == manager_id))
        if not mgr:
            raise NotFoundError(f"Manager with ID {manager_id} not found.")
        manager_name = mgr.full_name or mgr.username
        manager_email = mgr.email
        resolved_mid = mgr.id

    # 3. Resolve quarter
    if quarter_id is not None:
        quarter = db.scalar(select(Quarter).where(Quarter.id == quarter_id))
        if not quarter:
            raise NotFoundError(f"Quarter with ID {quarter_id} not found.")
    else:
        quarter = resolve_default_quarter(db, business_today())

    quarter_label = f"{quarter.financial_year} {quarter.quarter}" if quarter else "No Active Quarter"

    # 4. Fetch direct reports and their grade records
    conditions = [Employee.is_active.is_(True)]
    if resolved_mid is None:
        conditions.append(Employee.manager_id.is_(None))
    else:
        conditions.append(Employee.manager_id == resolved_mid)

    join_on = and_(
        QuarterlyGrade.employee_id == Employee.id,
        QuarterlyGrade.quarter_id == (quarter.id if quarter else -1),
    )

    rows = db.execute(
        select(Employee, QuarterlyGrade)
        .outerjoin(QuarterlyGrade, join_on)
        .where(*conditions)
        .order_by(Employee.employee_name.asc(), Employee.eid.asc())
    ).all()

    # 5. Build employee status items and aggregate distribution
    employees: list[ManagerDrillDownEmployee] = []
    grade_counts = {"A": 0, "B": 0, "C": 0, "D": 0, "NP": 0}
    graded_count = 0
    draft_count = 0
    not_started_count = 0

    for emp, qg in rows:
        if qg is None:
            status = "Not Started"
            grade_val = None
            not_payable_reason = None
            graded_at = None
            not_started_count += 1
        elif qg.status == "Draft":
            status = "Draft"
            grade_val = qg.grade
            not_payable_reason = qg.not_payable_reason
            graded_at = qg.graded_at
            draft_count += 1
        elif qg.status == "Submitted":
            status = "Submitted"
            grade_val = qg.grade
            not_payable_reason = qg.not_payable_reason
            graded_at = qg.graded_at
            graded_count += 1
            bucket = grade_bucket(qg.grade)
            if bucket and bucket in grade_counts:
                grade_counts[bucket] += 1
        else:
            status = qg.status
            grade_val = qg.grade
            not_payable_reason = qg.not_payable_reason
            graded_at = qg.graded_at

        employees.append(
            ManagerDrillDownEmployee(
                employee_id=emp.id,
                eid=emp.eid,
                employee_name=emp.employee_name,
                joining_date=emp.joining_date,
                status=status,
                grade=grade_val,
                not_payable_reason=not_payable_reason,
                graded_at=graded_at,
            )
        )

    total_employees = len(employees)
    completion_pct = (
        round((graded_count / total_employees) * 100, 1) if total_employees > 0 else 0.0
    )

    grade_distribution = GradeDistribution(
        grade_a=grade_counts["A"],
        grade_b=grade_counts["B"],
        grade_c=grade_counts["C"],
        grade_d=grade_counts["D"],
        not_payable=grade_counts["NP"],
    )

    last_reminded_at: datetime | None = None
    if resolved_mid is not None:
        last_reminded_at = db.scalar(
            select(func.max(AuditLog.created_at)).where(
                AuditLog.action.in_(["grading_reminder_sent", "automated_reminder_dispatched"]),
                AuditLog.entity_id == resolved_mid,
            )
        )

    return ManagerDrillDownResponse(
        manager_id=resolved_mid,
        manager_name=manager_name,
        manager_email=manager_email,
        quarter_id=quarter.id if quarter else None,
        quarter_label=quarter_label,
        total_employees=total_employees,
        graded_count=graded_count,
        draft_count=draft_count,
        not_started_count=not_started_count,
        completion_percentage=completion_pct,
        last_reminded_at=last_reminded_at,
        grade_distribution=grade_distribution,
        employees=employees,
    )
