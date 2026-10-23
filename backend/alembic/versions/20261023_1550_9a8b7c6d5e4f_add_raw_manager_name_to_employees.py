"""add_raw_manager_name_to_employees

Revision ID: 9a8b7c6d5e4f
Revises: 4d12c9e7c10d
Create Date: 2026-10-23 15:50:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "9a8b7c6d5e4f"
down_revision: Union[str, None] = "4d12c9e7c10d"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "employees",
        sa.Column("raw_manager_name", sa.String(length=100), nullable=True),
    )
    op.create_index(
        op.f("ix_employees_raw_manager_name"),
        "employees",
        ["raw_manager_name"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_employees_raw_manager_name"), table_name="employees")
    op.drop_column("employees", "raw_manager_name")
