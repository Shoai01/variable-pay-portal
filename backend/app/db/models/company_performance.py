from datetime import date
from decimal import Decimal

from sqlalchemy import CheckConstraint, Date, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.db.models.mixins import PERCENT, TimestampMixin


class CompanyPerformance(TimestampMixin, Base):
    """Company performance for a quarter. Source, period and missing-data behaviour are open
    questions. Linked to quarters by key (the ER diagram stored the quarter as free text)."""

    __tablename__ = "company_performance"
    __table_args__ = (
        UniqueConstraint("quarter_id", "effective_date"),
        CheckConstraint("performance_percentage >= 0", name="performance_non_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    quarter_id: Mapped[int] = mapped_column(ForeignKey("quarters.id", ondelete="RESTRICT"))
    performance_percentage: Mapped[Decimal] = mapped_column(PERCENT)
    effective_date: Mapped[date] = mapped_column(Date)
    remarks: Mapped[str | None] = mapped_column(String(255))
