from datetime import datetime

from sqlalchemy import DateTime, Numeric, func
from sqlalchemy.orm import Mapped, mapped_column

# Money and financial factors are always Numeric/Decimal, never float.
MONEY = Numeric(15, 2)
# Configured percentages (grade payout %, company performance %, increment %).
PERCENT = Numeric(5, 2)
# Calculated factors keep extra precision; the rounding rule is an open policy question.
FACTOR = Numeric(9, 4)

__all__ = ["FACTOR", "MONEY", "PERCENT", "TimestampMixin"]


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
