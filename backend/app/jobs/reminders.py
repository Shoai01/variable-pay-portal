"""Scheduled Background Job: Grading Window Reminders.

Stage 6 Implementation: Identifies managers with pending grade assignments
and dispatches reminder notifications prior to window closure.
"""

from sqlalchemy.orm import Session

from app.db.models.audit_log import AuditLog
from app.services.grading_stats import get_manager_grading_stats
from app.services.quarter_service import business_today, days_remaining, get_open_quarters


def run_grading_window_reminders(db: Session) -> int:
    """Scan open quarter windows and create system audit reminder logs for pending managers.

    Returns the total count of automated reminders dispatched.
    """
    today = business_today()
    open_quarters = get_open_quarters(db, today)

    total_reminded = 0

    for q in open_quarters:
        for team in get_manager_grading_stats(db, q.id):
            # Unassigned employees and inactive/non-grading accounts have nobody to remind.
            if (
                team.manager_id is None
                or not team.manager_is_active
                or team.manager_role != "Manager"
                or team.pending == 0
            ):
                continue

            db.add(
                AuditLog(
                    user_id=None,  # System action
                    action="automated_reminder_dispatched",
                    entity_type="User",
                    entity_id=team.manager_id,
                    details={
                        "quarter_id": q.id,
                        "financial_year": q.financial_year,
                        "quarter": q.quarter,
                        "manager_id": team.manager_id,
                        "manager_name": team.manager_name,
                        "pending_count": team.pending,
                        "days_remaining": days_remaining(q, today),
                    },
                )
            )
            total_reminded += 1

    if total_reminded > 0:
        db.commit()

    return total_reminded
