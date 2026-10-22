from sqlalchemy import Boolean, CheckConstraint, String, true
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.db.models.mixins import TimestampMixin


class User(TimestampMixin, Base):
    """Portal user. Authentication (SSO vs local) is undecided, so no credentials are stored yet."""

    __tablename__ = "users"
    __table_args__ = (
        # Coarse role from the product requirements; fine-grained permissions come with Stage 1.
        CheckConstraint("role IN ('Admin', 'Payroll', 'Manager')", name="role_valid"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(50), unique=True)
    full_name: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(100), unique=True)
    role: Mapped[str] = mapped_column(String(20))
    is_active: Mapped[bool] = mapped_column(Boolean, server_default=true())
