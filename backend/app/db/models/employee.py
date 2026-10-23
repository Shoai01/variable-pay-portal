from datetime import date

from sqlalchemy import Boolean, Date, ForeignKey, String, true
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.db.models.mixins import TimestampMixin


class Employee(TimestampMixin, Base):
    """Employee master data. Grades and salary history live in their own tables so an
    employee import can never overwrite them."""

    __tablename__ = "employees"

    id: Mapped[int] = mapped_column(primary_key=True)
    # EID is the unique business identifier; the internal id is the primary key.
    eid: Mapped[str] = mapped_column(String(50), unique=True)
    employee_name: Mapped[str] = mapped_column(String(100))
    joining_date: Mapped[date] = mapped_column(Date)
    resignation_date: Mapped[date | None] = mapped_column(Date)
    exit_date: Mapped[date | None] = mapped_column(Date)
    # How the Excel "Manager" value maps to a user is an open question (OPEN_QUESTIONS.md).
    manager_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), index=True
    )
    raw_manager_name: Mapped[str | None] = mapped_column(String(100), index=True, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, server_default=true())
