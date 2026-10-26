"""remove_unused_fy26_quarters

The portal starts at FY27, so the FY26 quarters that were pre-seeded for grade history are
not needed. Only quarters that nothing references are removed; any FY26 quarter that already
has grades, company performance or calculations is kept.

Revision ID: d9e3f4a5b6c7
Revises: c8d2e3f4a5b6
Create Date: 2026-10-26 16:00:00.000000
"""

from typing import Sequence, Union

from alembic import op

revision: str = "d9e3f4a5b6c7"
down_revision: Union[str, None] = "c8d2e3f4a5b6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        "DELETE FROM quarters WHERE financial_year = 'FY26' "
        "AND id NOT IN (SELECT quarter_id FROM quarterly_grades) "
        "AND id NOT IN (SELECT quarter_id FROM company_performance) "
        "AND id NOT IN (SELECT quarter_id FROM payout_calculations)"
    )


def downgrade() -> None:
    # Unused FY26 quarters are recreated on demand if ever needed.
    pass
