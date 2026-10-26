"""payroll_controlled_grading_windows

Grading windows are now opened by Payroll: window dates become optional, the window records
who opened/closed it, and the free-form ``is_active`` flag is dropped (the open/closed state is
derived from the window dates and ``window_closed_at``).

Revision ID: b7c1d2e3f4a5
Revises: 9a8b7c6d5e4f
Create Date: 2026-10-26 10:00:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "b7c1d2e3f4a5"
down_revision: Union[str, None] = "9a8b7c6d5e4f"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("quarters", sa.Column("window_opened_at", sa.DateTime(timezone=True)))
    op.add_column("quarters", sa.Column("window_opened_by", sa.Integer()))
    op.add_column("quarters", sa.Column("window_closed_at", sa.DateTime(timezone=True)))
    op.create_foreign_key(
        op.f("fk_quarters_window_opened_by_users"),
        "quarters",
        "users",
        ["window_opened_by"],
        ["id"],
        ondelete="RESTRICT",
    )
    op.alter_column("quarters", "grading_start_date", existing_type=sa.Date(), nullable=True)
    op.alter_column("quarters", "grading_end_date", existing_type=sa.Date(), nullable=True)

    # Windows that already exist were opened when the quarter row was created.
    op.execute("UPDATE quarters SET window_opened_at = created_at")

    op.create_check_constraint(
        op.f("ck_quarters_grading_window_complete"),
        "quarters",
        "(grading_start_date IS NULL AND grading_end_date IS NULL "
        "AND window_opened_at IS NULL) "
        "OR (grading_start_date IS NOT NULL AND grading_end_date IS NOT NULL "
        "AND window_opened_at IS NOT NULL)",
    )
    op.drop_column("quarters", "is_active")


def downgrade() -> None:
    op.add_column(
        "quarters",
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
    )
    # Quarters that never had a window get a placeholder one so the NOT NULL columns can return.
    op.execute(
        "UPDATE quarters SET grading_start_date = end_date + 1, "
        "grading_end_date = end_date + 21 WHERE grading_start_date IS NULL"
    )
    op.drop_constraint(op.f("ck_quarters_grading_window_complete"), "quarters", type_="check")
    op.alter_column("quarters", "grading_end_date", existing_type=sa.Date(), nullable=False)
    op.alter_column("quarters", "grading_start_date", existing_type=sa.Date(), nullable=False)
    op.drop_constraint(op.f("fk_quarters_window_opened_by_users"), "quarters", type_="foreignkey")
    op.drop_column("quarters", "window_closed_at")
    op.drop_column("quarters", "window_opened_by")
    op.drop_column("quarters", "window_opened_at")
