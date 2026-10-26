from datetime import date, datetime

from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.db.models.mixins import TimestampMixin


class Quarter(TimestampMixin, Base):
    """A financial-year quarter and the grading window Payroll opens for it.

    The window is not derived from the quarter: a quarter starts with no window at all, and
    Payroll opens one by choosing its dates (20 calendar days by default). ``window_opened_at``
    marks the window as activated; ``window_closed_at`` marks it as closed early by Payroll.
    """

    __tablename__ = "quarters"
    __table_args__ = (
        UniqueConstraint("financial_year", "quarter"),
        CheckConstraint("quarter IN ('Q1', 'Q2', 'Q3', 'Q4')", name="quarter_valid"),
        CheckConstraint("start_date <= end_date", name="period_ordered"),
        CheckConstraint("grading_start_date <= grading_end_date", name="grading_window_ordered"),
        CheckConstraint(
            "(grading_start_date IS NULL AND grading_end_date IS NULL "
            "AND window_opened_at IS NULL) "
            "OR (grading_start_date IS NOT NULL AND grading_end_date IS NOT NULL "
            "AND window_opened_at IS NOT NULL)",
            name="grading_window_complete",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    financial_year: Mapped[str] = mapped_column(String(10))  # e.g. "FY27"
    quarter: Mapped[str] = mapped_column(String(5))
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    grading_start_date: Mapped[date | None] = mapped_column(Date)
    grading_end_date: Mapped[date | None] = mapped_column(Date)
    window_opened_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    window_opened_by: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT")
    )
    window_closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
