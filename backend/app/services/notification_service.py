from datetime import date, datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import ForbiddenError, NotFoundError
from app.db.models.audit_log import AuditLog
from app.db.models.quarter import Quarter
from app.db.models.user import User
from app.schemas.notifications import (
    GradingAlertItem,
    PendingManagerItem,
    SendReminderRequest,
    SendReminderResponse,
)
from app.services.grading_service import ensure_default_quarters
from app.services.grading_stats import get_manager_grading_stats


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
        is_manager = user.role == "Manager"

        stats = get_manager_grading_stats(
            db, quarter.id, manager_id=user.id if is_manager else None
        )
        pending = sum(t.pending for t in stats)
        if pending <= 0:
            continue

        end_str = quarter.grading_end_date.strftime("%d %b %Y")
        if is_manager:
            # Manager-scoped: pending direct reports
            unit = "employee grade" if pending == 1 else "employee grades"
            msg = (
                f"{quarter.financial_year} {quarter.quarter} grading closes in {days_left} "
                f"days ({end_str}). You have {pending} {unit} awaiting submission."
            )
            action_url = "/grading"
        else:
            # Admin & Payroll: organization-wide pending count
            unit = "grade" if pending == 1 else "grades"
            msg = (
                f"{quarter.financial_year} {quarter.quarter} window closes in {days_left} "
                f"days ({end_str}). {pending} employee {unit} pending across all teams."
            )
            action_url = "/dashboard"

        alerts.append(
            GradingAlertItem(
                quarter_id=quarter.id,
                financial_year=quarter.financial_year,
                quarter=quarter.quarter,
                grading_end_date=quarter.grading_end_date,
                days_remaining=days_left,
                is_urgent=days_left <= 5,
                pending_count=pending,
                message=msg,
                action_url=action_url,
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

    # Only active Manager/Admin accounts can receive a reminder; an unassigned bucket
    # or an inactive manager has nobody to remind (the dashboard surfaces those instead).
    candidates = [
        t
        for t in get_manager_grading_stats(db, quarter.id)
        if t.manager_id is not None
        and t.manager_is_active
        and t.manager_role in ("Manager", "Admin")
        and t.pending > 0
    ]

    last_reminded: dict[int, datetime] = {}
    if candidates:
        last_reminded = {
            entity_id: created_at
            for entity_id, created_at in db.execute(
                select(AuditLog.entity_id, func.max(AuditLog.created_at))
                .where(
                    AuditLog.action == "grading_reminder_sent",
                    AuditLog.entity_id.in_([t.manager_id for t in candidates]),
                )
                .group_by(AuditLog.entity_id)
            ).all()
            if entity_id is not None
        }

    pending_list = [
        PendingManagerItem(
            manager_id=t.manager_id,
            manager_name=t.manager_name,
            manager_email=t.manager_email,
            total_assigned=t.total,
            submitted_count=t.submitted,
            pending_count=t.pending,
            last_reminded_at=last_reminded.get(t.manager_id),
        )
        for t in candidates
        if t.manager_id is not None
    ]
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
