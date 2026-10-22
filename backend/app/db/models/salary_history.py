from datetime import date
from decimal import Decimal

from sqlalchemy import CheckConstraint, Date, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.db.models.mixins import MONEY, PERCENT, TimestampMixin


class SalaryHistory(TimestampMixin, Base):
    """Salary increment history, kept apart from employee master data.

    Exact fields, source and editability are unconfirmed; these follow the ER diagram.
    """

    __tablename__ = "salary_history"
    __table_args__ = (
        UniqueConstraint("employee_id", "financial_year", "effective_date"),
        CheckConstraint("salary_amount >= 0", name="salary_non_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("employees.id", ondelete="RESTRICT"))
    financial_year: Mapped[str] = mapped_column(String(10))  # e.g. "FY25"
    salary_amount: Mapped[Decimal] = mapped_column(MONEY)
    increment_percentage: Mapped[Decimal | None] = mapped_column(PERCENT)
    effective_date: Mapped[date] = mapped_column(Date)
