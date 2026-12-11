"""Deduplicate reminder dispatch requests.

Revision ID: a2b6c7d8e9f0
Revises: f1a5b6c7d8e9
"""

import sqlalchemy as sa
from alembic import op

revision = "a2b6c7d8e9f0"
down_revision = "f1a5b6c7d8e9"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_index(
        "uq_audit_logs_reminder_request",
        "audit_logs",
        ["request_id", "action"],
        unique=True,
        postgresql_where=sa.text(
            "action IN ('grading_reminder_started', 'grading_reminder_finished')"
        ),
    )


def downgrade() -> None:
    op.drop_index("uq_audit_logs_reminder_request", table_name="audit_logs")
