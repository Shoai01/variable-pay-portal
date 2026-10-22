from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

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
    ManagerProgressItem,
    QuarterWindowItem,
)


def get_dashboard_summary(db: Session, user: User) -> DashboardSummaryResponse:
    today = date.today()

    # 1. Active Quarter & Grading Window
    quarter = db.scalar(
        select(Quarter).where(Quarter.is_active.is_(True)).order_by(Quarter.id.desc()).limit(1)
    )
    quarter_summary: ActiveQuarterSummary | None = None
    if quarter:
        is_open = quarter.grading_start_date <= today <= quarter.grading_end_date
        days_left = max(0, (quarter.grading_end_date - today).days) if is_open else None
        quarter_summary = ActiveQuarterSummary(
            id=quarter.id,
            financial_year=quarter.financial_year,
            quarter=quarter.quarter,
            start_date=quarter.start_date,
            end_date=quarter.end_date,
            grading_start_date=quarter.grading_start_date,
            grading_end_date=quarter.grading_end_date,
            is_grading_open=is_open,
            days_remaining=days_left,
        )

    # 2. Total Employees (Manager-scoped vs Portal-wide)
    emp_query = select(func.count(Employee.id)).where(Employee.is_active.is_(True))
    if user.role == "Manager":
        emp_query = emp_query.where(Employee.manager_id == user.id)
    total_employees = db.scalar(emp_query) or 0

    # 3. Graded Employees & Distribution in current active quarter
    graded_count = 0
    not_payable_count = 0
    grade_dist = GradeDistribution()

    if quarter:
        grade_base = select(QuarterlyGrade.grade, func.count(QuarterlyGrade.id)).where(
            QuarterlyGrade.quarter_id == quarter.id,
            QuarterlyGrade.status == "Submitted",
        )
        if user.role == "Manager":
            grade_base = grade_base.join(Employee, QuarterlyGrade.employee_id == Employee.id).where(
                Employee.manager_id == user.id
            )

        rows = db.execute(grade_base.group_by(QuarterlyGrade.grade)).all()
        for grade_val, count in rows:
            graded_count += count
            if grade_val == "A":
                grade_dist.grade_a = count
            elif grade_val == "B":
                grade_dist.grade_b = count
            elif grade_val == "C":
                grade_dist.grade_c = count
            elif grade_val == "D":
                grade_dist.grade_d = count
            elif grade_val == "Not Payable":
                grade_dist.not_payable = count
                not_payable_count += count

    pending_count = max(0, total_employees - graded_count)
    completion_pct = (
        round((graded_count / total_employees) * 100, 1) if total_employees > 0 else 0.0
    )
    pending_pct = round((pending_count / total_employees) * 100, 1) if total_employees > 0 else 0.0

    # 4. Manager-wise Grading Status
    manager_items: list[ManagerProgressItem] = []
    if user.role == "Manager":
        m_graded = graded_count
        m_pending = pending_count
        m_pct = completion_pct
        manager_items.append(
            ManagerProgressItem(
                manager_name=user.full_name or user.username,
                total_employees=total_employees,
                graded=m_graded,
                pending=m_pending,
                completion_percentage=m_pct,
            )
        )
    else:
        # Group all managers
        managers = db.scalars(
            select(User).where(User.role.in_(["Manager", "Admin"]), User.is_active.is_(True))
        ).all()
        for mgr in managers:
            mgr_total = (
                db.scalar(
                    select(func.count(Employee.id)).where(
                        Employee.manager_id == mgr.id, Employee.is_active.is_(True)
                    )
                )
                or 0
            )
            if mgr_total > 0:
                mgr_graded = 0
                if quarter:
                    mgr_graded = (
                        db.scalar(
                            select(func.count(QuarterlyGrade.id))
                            .join(Employee, QuarterlyGrade.employee_id == Employee.id)
                            .where(
                                QuarterlyGrade.quarter_id == quarter.id,
                                QuarterlyGrade.status == "Submitted",
                                Employee.manager_id == mgr.id,
                            )
                        )
                        or 0
                    )
                mgr_pending = max(0, mgr_total - mgr_graded)
                mgr_pct = round((mgr_graded / mgr_total) * 100, 1)
                manager_items.append(
                    ManagerProgressItem(
                        manager_name=mgr.full_name or mgr.username,
                        total_employees=mgr_total,
                        graded=mgr_graded,
                        pending=mgr_pending,
                        completion_percentage=mgr_pct,
                    )
                )

    # 5. Important Dates / Quarter Windows
    quarters = db.scalars(
        select(Quarter).order_by(Quarter.financial_year.desc(), Quarter.quarter.asc()).limit(4)
    ).all()
    quarter_windows: list[QuarterWindowItem] = []
    for q in quarters:
        if today < q.grading_start_date:
            status = "Upcoming"
        elif q.grading_start_date <= today <= q.grading_end_date:
            status = "Open"
        else:
            status = "Closed"

        start_str = q.grading_start_date.strftime("%d %b %Y")
        end_str = q.grading_end_date.strftime("%d %b %Y")
        period = f"{start_str} - {end_str}"
        quarter_windows.append(
            QuarterWindowItem(
                quarter_name=f"{q.quarter} Grading Window",
                period_label=period,
                status=status,
            )
        )

    # 6. Active Policy Version
    active_policy = db.scalar(
        select(PolicyVersion.version)
        .where(PolicyVersion.status == "Active")
        .order_by(PolicyVersion.id.desc())
        .limit(1)
    )

    # 7. Recent Activity
    act_query = select(AuditLog)
    if user.role != "Admin":
        act_query = act_query.where(AuditLog.user_id == user.id)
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
