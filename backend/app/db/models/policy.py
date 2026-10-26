from datetime import date
from decimal import Decimal
from typing import TYPE_CHECKING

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
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.db.models.mixins import PERCENT, TimestampMixin

if TYPE_CHECKING:
    from app.db.models.user import User


class PolicyVersion(TimestampMixin, Base):
    """A versioned, effective-dated variable-pay policy governing payout formulas,
    component weighting, and grade factors.
    """

    __tablename__ = "policy_versions"
    __table_args__ = (
        CheckConstraint("status IN ('Draft', 'Active', 'Inactive')", name="status_valid"),
        CheckConstraint(
            "effective_to IS NULL OR effective_to >= effective_from", name="dates_ordered"
        ),
        CheckConstraint(
            "individual_weight_percentage >= 0 AND company_weight_percentage >= 0",
            name="weights_non_negative",
        ),
        CheckConstraint(
            "individual_weight_percentage + company_weight_percentage = 100",
            name="weights_sum_to_100",
        ),
        CheckConstraint(
            "target_variable_percentage >= 0",
            name="target_variable_non_negative",
        ),
        CheckConstraint(
            "proration_method IN ('calendar_days', 'working_days', 'none')",
            name="proration_method_valid",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    version: Mapped[str] = mapped_column(String(20), unique=True)
    name: Mapped[str] = mapped_column(
        String(100), server_default=text("'Corporate Variable Pay Policy'")
    )
    description: Mapped[str | None] = mapped_column(String(255), nullable=True)
    effective_from: Mapped[date] = mapped_column(Date)
    effective_to: Mapped[date | None] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(20), server_default=text("'Draft'"))
    
    # Weighting breakdown: must sum to 100%
    individual_weight_percentage: Mapped[Decimal] = mapped_column(
        PERCENT, server_default=text("80.00")
    )
    company_weight_percentage: Mapped[Decimal] = mapped_column(
        PERCENT, server_default=text("20.00")
    )

    # Base target variable pay as % of annual base CTC
    target_variable_percentage: Mapped[Decimal] = mapped_column(
        PERCENT, server_default=text("10.00")
    )

    # Proration & eligibility rules
    proration_method: Mapped[str] = mapped_column(
        String(50), server_default=text("'calendar_days'")
    )
    resigned_employee_eligible: Mapped[bool] = mapped_column(
        Boolean, server_default=text("false")
    )

    created_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))

    # Relationships
    grade_rules: Mapped[list["GradeRule"]] = relationship(
        "GradeRule",
        back_populates="policy_version",
        cascade="all, delete-orphan",
        order_by="GradeRule.grade",
    )
    creator: Mapped["User"] = relationship("User", foreign_keys=[created_by])


class GradeRule(TimestampMixin, Base):
    """Payout percentage for a grade within one policy version (values come from policy data,
    never from code).
    """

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

    policy_version: Mapped["PolicyVersion"] = relationship(
        "PolicyVersion", back_populates="grade_rules"
    )
