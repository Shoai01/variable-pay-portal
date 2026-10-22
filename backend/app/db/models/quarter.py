from datetime import date

from sqlalchemy import Boolean, CheckConstraint, Date, String, UniqueConstraint, true
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.db.models.mixins import TimestampMixin


class Quarter(TimestampMixin, Base):
    """A financial-year quarter with an explicit grading window.

    Window dates are stored, not derived: whether the 20 days are calendar or working days
    is an open question.
    """

    __tablename__ = "quarters"
    __table_args__ = (
        UniqueConstraint("financial_year", "quarter"),
        CheckConstraint("quarter IN ('Q1', 'Q2', 'Q3', 'Q4')", name="quarter_valid"),
        CheckConstraint("start_date <= end_date", name="period_ordered"),
        CheckConstraint("grading_start_date <= grading_end_date", name="grading_window_ordered"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    financial_year: Mapped[str] = mapped_column(String(10))  # e.g. "FY27"
    quarter: Mapped[str] = mapped_column(String(5))
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    grading_start_date: Mapped[date] = mapped_column(Date)
    grading_end_date: Mapped[date] = mapped_column(Date)
    is_active: Mapped[bool] = mapped_column(Boolean, server_default=true())
