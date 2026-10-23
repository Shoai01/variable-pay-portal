from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import ForbiddenError, NotFoundError
from app.db.models.audit_log import AuditLog
from app.db.models.employee import Employee
from app.db.models.grade import QuarterlyGrade
from app.db.models.quarter import Quarter
from app.db.models.user import User
from app.schemas.notifications import (
    GradingAlertItem,
    PendingManagerItem,
    SendReminderRequest,
    SendReminderResponse,
)
from app.services.grading_service import ensure_default_quarters


def check_payroll_or_admin(user: User) -> None:
    if user.role not in ("Admin", "Payroll"):
        raise ForbiddenError(
            "Access denied: Reminder management is restricted to Payroll and Admin roles."
        )


def _resolve_target_quarter(db: Session, quarter_id: int | None = None) -> Quarter | None:
    ensure_default_quarters(db)
    if quarter_id is not None:
        return db.scalar(select(Quarter).where(Quarter.id == quarter_id))

    # Prefer quarter with active grading window, otherwise latest active quarter
    today = date.today()
    open_q = db.scalar(
        select(Quarter)
        .where(
            Quarter.is_active.is_(True),
            Quarter.grading_start_date <= today,
            today <= Quarter.grading_end_date,
        )
        .order_by(Quarter.id.desc())
    )
    if open_q:
        return open_q

    return db.scalar(select(Quarter).where(Quarter.is_active.is_(True)).order_by(Quarter.id.desc()))


def get_active_grading_alerts(db: Session, user: User) -> list[GradingAlertItem]:
    """Retrieve operational grading deadline alerts for the current user."""
    ensure_default_quarters(db)
    today = date.today()

    # Find quarters with active or upcoming grading windows
    quarters = db.scalars(
        select(Quarter)
        .where(
            Quarter.is_active.is_(True),
            Quarter.grading_start_date <= today,
            today <= Quarter.grading_end_date,
        )
        .order_by(Quarter.grading_end_date.asc())
    ).all()

    alerts: list[GradingAlertItem] = []

    for quarter in quarters:
        days_left = max(0, (quarter.grading_end_date - today).days)

        if user.role == "Manager":
            # Manager-scoped: pending direct reports
            total_assigned = (
                db.scalar(
                    select(func.count(Employee.id)).where(
                        Employee.manager_id == user.id, Employee.is_active.is_(True)
                    )
                )
                or 0
            )
            submitted_count = (
                db.scalar(
                    select(func.count(QuarterlyGrade.id))
                    .join(Employee, QuarterlyGrade.employee_id == Employee.id)
                    .where(
                        QuarterlyGrade.quarter_id == quarter.id,
                        QuarterlyGrade.status == "Submitted",
                        Employee.manager_id == user.id,
                    )
                )
                or 0
            )
            pending = max(0, total_assigned - submitted_count)

            if pending > 0:
                is_urgent = days_left <= 5
                unit = "employee grade" if pending == 1 else "employee grades"
                end_str = quarter.grading_end_date.strftime("%d %b %Y")
                msg = (
                    f"{quarter.financial_year} {quarter.quarter} grading closes in {days_left} "
                    f"days ({end_str}). You have {pending} {unit} awaiting submission."
                )
                alerts.append(
                    GradingAlertItem(
                        quarter_id=quarter.id,
                        financial_year=quarter.financial_year,
                        quarter=quarter.quarter,
                        grading_end_date=quarter.grading_end_date,
                        days_remaining=days_left,
                        is_urgent=is_urgent,
                        pending_count=pending,
                        message=msg,
                        action_url="/grading",
                    )
                )

        else:
            # Admin & Payroll: organization-wide pending count
            total_assigned = (
                db.scalar(
                    select(func.count(Employee.id)).where(
                        Employee.manager_id.isnot(None), Employee.is_active.is_(True)
                    )
                )
                or 0
            )
            submitted_count = (
                db.scalar(
                    select(func.count(QuarterlyGrade.id)).where(
                        QuarterlyGrade.quarter_id == quarter.id,
                        QuarterlyGrade.status == "Submitted",
                    )
                )
                or 0
            )
            pending = max(0, total_assigned - submitted_count)

            if pending > 0:
                is_urgent = days_left <= 5
                unit = "grade" if pending == 1 else "grades"
                end_str = quarter.grading_end_date.strftime("%d %b %Y")
                msg = (
                    f"{quarter.financial_year} {quarter.quarter} window closes in {days_left} "
                    f"days ({end_str}). {pending} employee {unit} pending across all teams."
                )
                alerts.append(
                    GradingAlertItem(
                        quarter_id=quarter.id,
                        financial_year=quarter.financial_year,
                        quarter=quarter.quarter,
                        grading_end_date=quarter.grading_end_date,
                        days_remaining=days_left,
                        is_urgent=is_urgent,
                        pending_count=pending,
                        message=msg,
                        action_url="/dashboard",
                    )
                )

    return alerts


def get_pending_managers_summary(
    db: Session,
    user: User,
    quarter_id: int | None = None,
) -> list[PendingManagerItem]:
    """Return all managers who have pending submissions for the target quarter."""
    check_payroll_or_admin(user)

    quarter = _resolve_target_quarter(db, quarter_id)
    if not quarter:
        return []

    managers = db.scalars(
        select(User).where(User.role.in_(["Manager", "Admin"]), User.is_active.is_(True))
    ).all()

    pending_list: list[PendingManagerItem] = []

    for mgr in managers:
        assigned = (
            db.scalar(
                select(func.count(Employee.id)).where(
                    Employee.manager_id == mgr.id, Employee.is_active.is_(True)
                )
            )
            or 0
        )
        if assigned == 0:
            continue

        submitted = (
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
        pending = max(0, assigned - submitted)

        if pending > 0:
            last_log = db.scalar(
                select(AuditLog)
                .where(
                    AuditLog.action == "grading_reminder_sent",
                    AuditLog.entity_id == mgr.id,
                )
                .order_by(AuditLog.id.desc())
                .limit(1)
            )

            pending_list.append(
                PendingManagerItem(
                    manager_id=mgr.id,
                    manager_name=mgr.full_name or mgr.username,
                    manager_email=mgr.email,
                    total_assigned=assigned,
                    submitted_count=submitted,
                    pending_count=pending,
                    last_reminded_at=last_log.created_at if last_log else None,
                )
            )

    pending_list.sort(key=lambda m: m.pending_count, reverse=True)
    return pending_list


def send_grading_reminders(
    db: Session,
    user: User,
    request: SendReminderRequest,
) -> SendReminderResponse:
    """Send in-portal grading reminder notifications and record immutable audit logs."""
    check_payroll_or_admin(user)

    quarter = _resolve_target_quarter(db, request.quarter_id)
    if not quarter:
        raise NotFoundError("Active quarter not found for reminder dispatch.")

    recipients: list[str] = []

    if request.manager_id:
        target_manager = db.scalar(select(User).where(User.id == request.manager_id))
        if not target_manager:
            raise NotFoundError(f"Manager with ID {request.manager_id} not found.")

        audit = AuditLog(
            user_id=user.id,
            action="grading_reminder_sent",
            entity_type="User",
            entity_id=target_manager.id,
            details={
                "quarter_id": quarter.id,
                "financial_year": quarter.financial_year,
                "quarter": quarter.quarter,
                "manager_id": target_manager.id,
                "manager_name": target_manager.full_name or target_manager.username,
                "manager_email": target_manager.email,
            },
        )
        db.add(audit)
        recipients.append(target_manager.full_name or target_manager.username)

    else:
        pending_managers = get_pending_managers_summary(db, user, quarter.id)
        for pm in pending_managers:
            audit = AuditLog(
                user_id=user.id,
                action="grading_reminder_sent",
                entity_type="User",
                entity_id=pm.manager_id,
                details={
                    "quarter_id": quarter.id,
                    "financial_year": quarter.financial_year,
                    "quarter": quarter.quarter,
                    "manager_id": pm.manager_id,
                    "manager_name": pm.manager_name,
                    "manager_email": pm.manager_email,
                    "pending_count": pm.pending_count,
                },
            )
            db.add(audit)
            recipients.append(pm.manager_name)

    db.commit()

    quarter_label = f"{quarter.financial_year} {quarter.quarter}"
    return SendReminderResponse(
        reminders_sent=len(recipients),
        quarter_label=quarter_label,
        recipients=recipients,
        message=f"Dispatched {len(recipients)} grading reminders for {quarter_label}.",
    )
