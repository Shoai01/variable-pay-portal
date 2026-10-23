"""Scheduled Background Job: Grading Window Reminders.

Stage 6 Implementation: Identifies managers with pending grade assignments
and dispatches reminder notifications prior to window closure.
"""

from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models.audit_log import AuditLog
from app.db.models.quarter import Quarter
from app.services.grading_stats import get_manager_grading_stats


def run_grading_window_reminders(db: Session) -> int:
    """Scan open quarter windows and create system audit reminder logs for pending managers.

    Returns the total count of automated reminders dispatched.
    """
    today = date.today()
    open_quarters = db.scalars(
        select(Quarter).where(
            Quarter.is_active.is_(True),
            Quarter.grading_start_date <= today,
            today <= Quarter.grading_end_date,
        )
    ).all()

    total_reminded = 0

    for q in open_quarters:
        for team in get_manager_grading_stats(db, q.id):
            # Unassigned employees and inactive/non-grading accounts have nobody to remind.
            if (
                team.manager_id is None
                or not team.manager_is_active
                or team.manager_role not in ("Manager", "Admin")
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
                        "days_remaining": max(0, (q.grading_end_date - today).days),
                    },
                )
            )
            total_reminded += 1

    if total_reminded > 0:
        db.commit()

    return total_reminded
