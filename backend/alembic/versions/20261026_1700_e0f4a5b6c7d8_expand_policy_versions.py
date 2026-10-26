"""expand_policy_versions

Adds component weights (individual vs company performance), target variable pay percentage,
and proration/eligibility settings to policy_versions table.

Revision ID: e0f4a5b6c7d8
Revises: d9e3f4a5b6c7
Create Date: 2026-10-26 17:00:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "e0f4a5b6c7d8"
down_revision: Union[str, None] = "d9e3f4a5b6c7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "policy_versions",
        sa.Column(
            "name",
            sa.String(length=100),
            server_default=sa.text("'Corporate Variable Pay Policy'"),
            nullable=False,
        ),
    )
    op.add_column(
        "policy_versions",
        sa.Column("description", sa.String(length=255), nullable=True),
    )
    op.add_column(
        "policy_versions",
        sa.Column(
            "individual_weight_percentage",
            sa.Numeric(precision=5, scale=2),
            server_default=sa.text("80.00"),
            nullable=False,
        ),
    )
    op.add_column(
        "policy_versions",
        sa.Column(
            "company_weight_percentage",
            sa.Numeric(precision=5, scale=2),
            server_default=sa.text("20.00"),
            nullable=False,
        ),
    )
    op.add_column(
        "policy_versions",
        sa.Column(
            "target_variable_percentage",
            sa.Numeric(precision=5, scale=2),
            server_default=sa.text("10.00"),
            nullable=False,
        ),
    )
    op.add_column(
        "policy_versions",
        sa.Column(
            "proration_method",
            sa.String(length=50),
            server_default=sa.text("'calendar_days'"),
            nullable=False,
        ),
    )
    op.add_column(
        "policy_versions",
        sa.Column(
            "resigned_employee_eligible",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )

    op.create_check_constraint(
        "ck_policy_versions_weights_non_negative",
        "policy_versions",
        "individual_weight_percentage >= 0 AND company_weight_percentage >= 0",
    )
    op.create_check_constraint(
        "ck_policy_versions_weights_sum_to_100",
        "policy_versions",
        "individual_weight_percentage + company_weight_percentage = 100",
    )
    op.create_check_constraint(
        "ck_policy_versions_target_variable_non_negative",
        "policy_versions",
        "target_variable_percentage >= 0",
    )
    op.create_check_constraint(
        "ck_policy_versions_proration_method_valid",
        "policy_versions",
        "proration_method IN ('calendar_days', 'working_days', 'none')",
    )


def downgrade() -> None:
    op.drop_constraint("ck_policy_versions_proration_method_valid", "policy_versions", type_="check")
    op.drop_constraint("ck_policy_versions_target_variable_non_negative", "policy_versions", type_="check")
    op.drop_constraint("ck_policy_versions_weights_sum_to_100", "policy_versions", type_="check")
    op.drop_constraint("ck_policy_versions_weights_non_negative", "policy_versions", type_="check")

    op.drop_column("policy_versions", "resigned_employee_eligible")
    op.drop_column("policy_versions", "proration_method")
    op.drop_column("policy_versions", "target_variable_percentage")
    op.drop_column("policy_versions", "company_weight_percentage")
    op.drop_column("policy_versions", "individual_weight_percentage")
    op.drop_column("policy_versions", "description")
    op.drop_column("policy_versions", "name")
