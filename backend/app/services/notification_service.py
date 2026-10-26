from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import BadRequestError, ForbiddenError, NotFoundError
from app.db.models.audit_log import AuditLog
from app.db.models.quarter import Quarter
from app.db.models.user import User
from app.schemas.notifications import (
    GradingAlertItem,
    PendingManagerItem,
    SendReminderRequest,
    SendReminderResponse,
)
from app.services.grading_stats import get_manager_grading_stats
from app.services.quarter_service import (
    business_today,
    days_remaining,
    ensure_default_quarters,
    get_pending_window_quarters,
    is_window_open,
    resolve_quarter,
)


def check_payroll_or_admin(user: User) -> None:
    if user.role != "Payroll":
        raise ForbiddenError("Access denied: Reminder management is restricted to Payroll.")


def _resolve_target_quarter(db: Session, quarter_id: int | None = None) -> Quarter | None:
    ensure_default_quarters(db)
    return resolve_quarter(db, quarter_id, business_today())


def get_active_grading_alerts(db: Session, user: User) -> list[GradingAlertItem]:
    """Grading window alerts for the current user.

    A window raises an alert as soon as Payroll opens it (or schedules it) and for as long as
    the user still has grades pending: Managers see their own team, Payroll sees the whole
    organisation. Admin does not grade and receives no alerts.
    """
    ensure_default_quarters(db)
    today = business_today()
    alerts: list[GradingAlertItem] = []
    if user.role == "Admin":
        return alerts  # Admin manages accounts only and has no grading work.

    for quarter in get_pending_window_quarters(db, today):
        if quarter.grading_start_date is None or quarter.grading_end_date is None:
            continue
        is_manager = user.role == "Manager"
        stats = get_manager_grading_stats(
            db, quarter.id, manager_id=user.id if is_manager else None
        )
        pending = sum(t.pending for t in stats)
        if pending <= 0:
            continue

        label = f"{quarter.financial_year} {quarter.quarter}"
        start_str = quarter.grading_start_date.strftime("%d %b %Y")
        end_str = quarter.grading_end_date.strftime("%d %b %Y")
        is_open = is_window_open(quarter, today)
        days_left = days_remaining(quarter, today) or 0

        if is_manager:
            unit = "employee grade" if pending == 1 else "employee grades"
            subject = f"You have {pending} {unit} awaiting submission."
            action_url = "/grading"
        else:
            unit = "grade" if pending == 1 else "grades"
            subject = f"{pending} employee {unit} pending across all teams."
            action_url = "/dashboard"

        if is_open:
            day_word = "day" if days_left == 1 else "days"
            msg = (
                f"{label} grading is open until {end_str} ({days_left} {day_word} left). {subject}"
            )
        else:
            msg = f"{label} grading opens on {start_str} and closes on {end_str}. {subject}"

        alerts.append(
            GradingAlertItem(
                quarter_id=quarter.id,
                financial_year=quarter.financial_year,
                quarter=quarter.quarter,
                grading_start_date=quarter.grading_start_date,
                grading_end_date=quarter.grading_end_date,
                window_status="Open" if is_open else "Scheduled",
                days_remaining=days_left,
                is_urgent=is_open and days_left <= 5,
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
        and t.manager_role == "Manager"
        and t.pending > 0
    ]

    last_reminded: dict[int, datetime] = {}
    if candidates:
        last_reminded = {
            entity_id: created_at
            for entity_id, created_at in db.execute(
                select(AuditLog.entity_id, func.max(AuditLog.created_at))
                .where(
                    AuditLog.action.in_(["grading_reminder_sent", "automated_reminder_dispatched"]),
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
    if not is_window_open(quarter, business_today()):
        raise BadRequestError(
            f"The grading window for {quarter.financial_year} {quarter.quarter} is not open, "
            "so reminders cannot be sent."
        )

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
