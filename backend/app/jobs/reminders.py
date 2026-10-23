"""Scheduled Background Job: Grading Window Reminders.

Stage 6 Implementation: Identifies managers with pending grade assignments
and dispatches reminder notifications prior to window closure.
"""

from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models.audit_log import AuditLog
from app.db.models.employee import Employee
from app.db.models.grade import QuarterlyGrade
from app.db.models.quarter import Quarter
from app.db.models.user import User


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
        managers = db.scalars(
            select(User).where(User.role.in_(["Manager", "Admin"]), User.is_active.is_(True))
        ).all()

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
                        QuarterlyGrade.quarter_id == q.id,
                        QuarterlyGrade.status == "Submitted",
                        Employee.manager_id == mgr.id,
                    )
                )
                or 0
            )
            pending = max(0, assigned - submitted)

            if pending > 0:
                audit = AuditLog(
                    user_id=None,  # System action
                    action="automated_reminder_dispatched",
                    entity_type="User",
                    entity_id=mgr.id,
                    details={
                        "quarter_id": q.id,
                        "financial_year": q.financial_year,
                        "quarter": q.quarter,
                        "manager_id": mgr.id,
                        "manager_name": mgr.full_name or mgr.username,
                        "pending_count": pending,
                        "days_remaining": max(0, (q.grading_end_date - today).days),
                    },
                )
                db.add(audit)
                total_reminded += 1

    if total_reminded > 0:
        db.commit()

    return total_reminded
