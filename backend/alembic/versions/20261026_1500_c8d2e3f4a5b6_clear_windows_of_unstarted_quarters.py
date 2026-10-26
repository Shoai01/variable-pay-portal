"""clear_windows_of_unstarted_quarters

The previous migration treated every pre-seeded placeholder window as opened by Payroll,
including windows on quarters that have not started yet. A window can only exist for a
quarter that has started, so clear the placeholders on future quarters.

Revision ID: c8d2e3f4a5b6
Revises: b7c1d2e3f4a5
Create Date: 2026-10-26 15:00:00.000000
"""

from typing import Sequence, Union

from alembic import op

revision: str = "c8d2e3f4a5b6"
down_revision: Union[str, None] = "b7c1d2e3f4a5"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        "UPDATE quarters SET grading_start_date = NULL, grading_end_date = NULL, "
        "window_opened_at = NULL, window_opened_by = NULL, window_closed_at = NULL "
        "WHERE start_date > CURRENT_DATE"
    )


def downgrade() -> None:
    # The cleared placeholder windows carried no information worth restoring.
    pass
