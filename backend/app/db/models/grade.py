from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String, UniqueConstraint, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.db.models.mixins import TimestampMixin

# "Not Payable" requires a non-blank reason (approved requirement).
_NOT_PAYABLE_NEEDS_REASON = (
    "grade <> 'Not Payable' OR "
    "(not_payable_reason IS NOT NULL AND length(trim(not_payable_reason)) > 0)"
)


class QuarterlyGrade(TimestampMixin, Base):
    """One grade per employee per quarter.

    The set of valid grades is deliberately not a DB constraint: Grade D is unapproved and the
    allowed grades come from the policy's grade rules, validated in the service layer.
    """

    __tablename__ = "quarterly_grades"
    __table_args__ = (
        UniqueConstraint("employee_id", "quarter_id"),
        CheckConstraint(_NOT_PAYABLE_NEEDS_REASON, name="not_payable_requires_reason"),
        CheckConstraint("status IN ('Draft', 'Submitted')", name="status_valid"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("employees.id", ondelete="RESTRICT"))
    quarter_id: Mapped[int] = mapped_column(
        ForeignKey("quarters.id", ondelete="RESTRICT"), index=True
    )
    grade: Mapped[str] = mapped_column(String(20))
    not_payable_reason: Mapped[str | None] = mapped_column(String(255))
    graded_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    graded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String(20), server_default=text("'Draft'"))
    revision: Mapped[int] = mapped_column(server_default=text("0"))
    reopen_comment: Mapped[str | None] = mapped_column(String(255))


class QuarterlyGradeHistory(Base):
    """Append-only record of every change to a quarterly grade (blocked from UPDATE/DELETE by a
    database trigger created in the migration)."""

    __tablename__ = "quarterly_grade_history"

    id: Mapped[int] = mapped_column(primary_key=True)
    quarterly_grade_id: Mapped[int] = mapped_column(
        ForeignKey("quarterly_grades.id", ondelete="RESTRICT"), index=True
    )
    grade: Mapped[str] = mapped_column(String(20))
    not_payable_reason: Mapped[str | None] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(20))
    reopen_comment: Mapped[str | None] = mapped_column(String(255))
    changed_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    changed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
