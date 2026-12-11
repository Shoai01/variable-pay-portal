"""Track individual quarterly grade reopening.

Revision ID: f1a5b6c7d8e9
Revises: e0f4a5b6c7d8
"""

import sqlalchemy as sa
from alembic import op

revision = "f1a5b6c7d8e9"
down_revision = "e0f4a5b6c7d8"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "quarterly_grades", sa.Column("revision", sa.Integer(), server_default="0", nullable=False)
    )
    op.add_column("quarterly_grades", sa.Column("reopen_comment", sa.String(255)))
    op.add_column("quarterly_grade_history", sa.Column("reopen_comment", sa.String(255)))


def downgrade() -> None:
    op.drop_column("quarterly_grade_history", "reopen_comment")
    op.drop_column("quarterly_grades", "reopen_comment")
    op.drop_column("quarterly_grades", "revision")
