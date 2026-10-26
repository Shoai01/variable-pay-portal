from decimal import Decimal
from typing import TYPE_CHECKING, Any

from sqlalchemy import CheckConstraint, ForeignKey, Index, String, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.db.models.mixins import FACTOR, MONEY, TimestampMixin

if TYPE_CHECKING:
    from app.db.models.company_performance import CompanyPerformance
    from app.db.models.employee import Employee
    from app.db.models.policy import PolicyVersion
    from app.db.models.quarter import Quarter
    from app.db.models.user import User


class PayoutCalculation(TimestampMixin, Base):
    """One calculation result, reproducible from its policy version and input snapshot.

    Recalculation/correction rules are undecided, so there is deliberately no uniqueness on
    (employee, quarter): a recalculation is a new row. 'Excluded' comes from the wireframes
    and is unconfirmed.
    """

    __tablename__ = "payout_calculations"
    __table_args__ = (
        CheckConstraint("status IN ('Calculated', 'Excluded', 'Finalized')", name="status_valid"),
        Index("ix_payout_calculations_employee_id_quarter_id", "employee_id", "quarter_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("employees.id", ondelete="RESTRICT"))
    quarter_id: Mapped[int] = mapped_column(ForeignKey("quarters.id", ondelete="RESTRICT"))
    policy_version_id: Mapped[int] = mapped_column(
        ForeignKey("policy_versions.id", ondelete="RESTRICT")
    )
    company_performance_id: Mapped[int | None] = mapped_column(
        # Explicit name: the generated one would exceed PostgreSQL's 63-character limit.
        ForeignKey(
            "company_performance.id",
            ondelete="RESTRICT",
            name="fk_payout_calculations_company_performance",
        )
    )
    eligible_amount: Mapped[Decimal] = mapped_column(MONEY)
    grade_factor: Mapped[Decimal | None] = mapped_column(FACTOR)
    company_factor: Mapped[Decimal | None] = mapped_column(FACTOR)
    performance_factor: Mapped[Decimal | None] = mapped_column(FACTOR)
    proration_factor: Mapped[Decimal | None] = mapped_column(FACTOR)
    calculated_amount: Mapped[Decimal] = mapped_column(MONEY)
    status: Mapped[str] = mapped_column(String(20), server_default=text("'Calculated'"))
    # Every input used (grade, factors, dates, amounts) so the result can be reproduced.
    input_snapshot: Mapped[dict[str, Any]] = mapped_column(JSONB)
    calculated_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))

    # Relationships
    employee: Mapped["Employee"] = relationship("Employee", foreign_keys=[employee_id])
    quarter: Mapped["Quarter"] = relationship("Quarter", foreign_keys=[quarter_id])
    policy_version: Mapped["PolicyVersion"] = relationship(
        "PolicyVersion", foreign_keys=[policy_version_id]
    )
    company_performance: Mapped["CompanyPerformance | None"] = relationship(
        "CompanyPerformance", foreign_keys=[company_performance_id]
    )
    calculator: Mapped["User"] = relationship("User", foreign_keys=[calculated_by])
