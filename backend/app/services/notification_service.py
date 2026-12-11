from datetime import datetime
from uuid import uuid4

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import BadRequestError, ConflictError, ForbiddenError, NotFoundError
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
from app.services.reminder_email_service import send_reminder_emails


def _require_payroll(user: User) -> None:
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
    _require_payroll(user)

    quarter = _resolve_target_quarter(db, quarter_id)
    if not quarter:
        return []

    # Only active Manager accounts can receive a reminder; an unassigned bucket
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
                    AuditLog.details["quarter_id"].as_integer() == quarter.id,
                )
                .group_by(AuditLog.entity_id)
            ).all()
            if entity_id is not None
        }

    pending_list = [
        PendingManagerItem(
            manager_id=t.manager_id,
            manager_name=t.manager_name,
            manager_email=t.manager_email or "",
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


def _reminder_request_event(db: Session, request_id: str, action: str) -> AuditLog | None:
    return db.scalar(
        select(AuditLog).where(AuditLog.request_id == request_id, AuditLog.action == action)
    )


def _reminder_response(
    db: Session,
    quarter_label: str,
    recipient_ids: list[int],
    email_enabled: bool,
    emails_accepted: int,
) -> SendReminderResponse:
    managers = {
        manager.id: manager.full_name or manager.username
        for manager in db.scalars(select(User).where(User.id.in_(recipient_ids)))
    }
    count = len(recipient_ids)
    emails_failed = count - emails_accepted if email_enabled else 0
    message = f"Recorded {count} in-portal reminders for {quarter_label}."
    if email_enabled:
        message += f" The email relay accepted {emails_accepted} of {count} emails."
    elif count:
        message += " Email reminders are disabled."
    return SendReminderResponse(
        reminders_sent=count,
        quarter_label=quarter_label,
        recipients=[managers[manager_id] for manager_id in recipient_ids if manager_id in managers],
        recipient_ids=recipient_ids,
        email_enabled=email_enabled,
        emails_accepted=emails_accepted,
        emails_failed=emails_failed,
        message=message,
    )


def _replay_reminder_request(
    db: Session,
    started: AuditLog,
    request_id: str,
    actor_id: int,
    request: SendReminderRequest,
) -> SendReminderResponse:
    scope = started.details or {}
    if (
        started.user_id != actor_id
        or scope.get("requested_quarter_id") != request.quarter_id
        or scope.get("manager_id") != request.manager_id
    ):
        raise ConflictError("This reminder request ID is already in use.")

    finished = _reminder_request_event(db, request_id, "grading_reminder_finished")
    if finished is None or finished.details is None:
        raise ConflictError("This reminder request was recorded but its outcome is not confirmed.")

    details = finished.details
    return _reminder_response(
        db,
        details["quarter_label"],
        details["recipient_ids"],
        details["email_enabled"],
        details["emails_accepted"],
    )


def send_grading_reminders(
    db: Session,
    user: User,
    request: SendReminderRequest,
    settings: Settings,
) -> SendReminderResponse:
    """Record in-portal reminders and optionally email the same eligible managers."""
    _require_payroll(user)
    actor_id = user.id
    request_id = str(request.request_id or uuid4())
    started = _reminder_request_event(db, request_id, "grading_reminder_started")
    if started is not None:
        return _replay_reminder_request(db, started, request_id, actor_id, request)

    quarter = _resolve_target_quarter(db, request.quarter_id)
    if not quarter:
        raise NotFoundError("Active quarter not found for reminder dispatch.")
    deadline = quarter.grading_end_date
    if deadline is None or not is_window_open(quarter, business_today()):
        raise BadRequestError(
            f"The grading window for {quarter.financial_year} {quarter.quarter} is not open, "
            "so reminders cannot be sent."
        )

    quarter_id = quarter.id
    quarter_label = f"{quarter.financial_year} {quarter.quarter}"
    managers = get_pending_managers_summary(db, user, quarter_id)
    if request.manager_id is not None:
        managers = [manager for manager in managers if manager.manager_id == request.manager_id]
        if not managers:
            raise BadRequestError(
                "This manager has no eligible pending grades in the selected window."
            )

    db.add(
        AuditLog(
            user_id=actor_id,
            action="grading_reminder_started",
            entity_type="Quarter",
            entity_id=quarter_id,
            request_id=request_id,
            details={"requested_quarter_id": request.quarter_id, "manager_id": request.manager_id},
        )
    )
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        started = _reminder_request_event(db, request_id, "grading_reminder_started")
        if started is None:
            raise
        return _replay_reminder_request(db, started, request_id, actor_id, request)

    for manager in managers:
        db.add(
            AuditLog(
                user_id=actor_id,
                action="grading_reminder_sent",
                entity_type="User",
                entity_id=manager.manager_id,
                request_id=request_id,
                details={"quarter_id": quarter_id, "pending_count": manager.pending_count},
            )
        )
    # Persist the claim before contacting the relay so HTTP retries never send it again.
    db.commit()

    accepted: set[int] = set()
    if settings.smtp_enabled and managers:
        accepted = send_reminder_emails(settings, managers, quarter_label, deadline)
        for manager in managers:
            db.add(
                AuditLog(
                    user_id=actor_id,
                    action=(
                        "grading_reminder_email_accepted"
                        if manager.manager_id in accepted
                        else "grading_reminder_email_unconfirmed"
                    ),
                    entity_type="User",
                    entity_id=manager.manager_id,
                    request_id=request_id,
                    details={"quarter_id": quarter_id},
                )
            )

    recipient_ids = [manager.manager_id for manager in managers]
    db.add(
        AuditLog(
            user_id=actor_id,
            action="grading_reminder_finished",
            entity_type="Quarter",
            entity_id=quarter_id,
            request_id=request_id,
            details={
                "quarter_label": quarter_label,
                "recipient_ids": recipient_ids,
                "email_enabled": settings.smtp_enabled,
                "emails_accepted": len(accepted),
            },
        )
    )
    db.commit()

    return _reminder_response(
        db, quarter_label, recipient_ids, settings.smtp_enabled, len(accepted)
    )
