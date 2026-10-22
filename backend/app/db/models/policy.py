from datetime import date
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    ForeignKey,
    String,
    UniqueConstraint,
    text,
    true,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.db.models.mixins import PERCENT, TimestampMixin


class PolicyVersion(TimestampMixin, Base):
    """A versioned, effective-dated variable-pay policy. New policies start as Draft.

    Weighting, salary bands and eligibility/proration rules are not modelled yet: they are
    unapproved (OPEN_QUESTIONS.md) and will be added once the policy is defined.
    """

    __tablename__ = "policy_versions"
    __table_args__ = (
        CheckConstraint("status IN ('Draft', 'Active', 'Inactive')", name="status_valid"),
        CheckConstraint(
            "effective_to IS NULL OR effective_to >= effective_from", name="dates_ordered"
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    version: Mapped[str] = mapped_column(String(20), unique=True)
    effective_from: Mapped[date] = mapped_column(Date)
    effective_to: Mapped[date | None] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(20), server_default=text("'Draft'"))
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))


class GradeRule(TimestampMixin, Base):
    """Payout percentage for a grade within one policy version (values come from policy data,
    never from code)."""

    __tablename__ = "grade_rules"
    __table_args__ = (
        UniqueConstraint("policy_version_id", "grade"),
        CheckConstraint("payout_percentage >= 0", name="payout_non_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    policy_version_id: Mapped[int] = mapped_column(
        ForeignKey("policy_versions.id", ondelete="RESTRICT")
    )
    grade: Mapped[str] = mapped_column(String(20))
    payout_percentage: Mapped[Decimal] = mapped_column(PERCENT)
    is_active: Mapped[bool] = mapped_column(Boolean, server_default=true())
