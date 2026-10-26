from datetime import datetime
from decimal import Decimal
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class PayoutReportItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    calculation_id: int
    employee_id: int
    eid: str
    employee_name: str
    manager_name: str
    quarter_label: str
    policy_version: str
    base_salary: Decimal
    eligible_amount: Decimal
    grade: str
    grade_factor: Decimal
    company_factor: Decimal
    performance_factor: Decimal
    proration_factor: Decimal
    calculated_amount: Decimal
    status: str
    reason: str | None = None
    calculated_at: datetime


class PayoutReportSummary(BaseModel):
    quarter_id: int
    quarter_label: str
    policy_version: str
    total_employees: int
    paid_employees_count: int
    excluded_employees_count: int
    total_payout_amount: Decimal
    average_payout_amount: Decimal
    max_payout_amount: Decimal
    min_payout_amount: Decimal


class PayoutReportResponse(BaseModel):
    summary: PayoutReportSummary | None = None
    items: list[PayoutReportItem] = Field(default_factory=list)


class ManagerComplianceItem(BaseModel):
    manager_id: int
    manager_name: str
    total_reports: int
    graded_count: int
    pending_count: int
    completion_percentage: Decimal
    grade_a_count: int
    grade_b_count: int
    grade_c_count: int
    grade_d_count: int
    not_payable_count: int


class ManagerComplianceResponse(BaseModel):
    quarter_label: str
    total_managers: int
    total_employees: int
    total_graded: int
    overall_completion_percentage: Decimal
    items: list[ManagerComplianceItem] = Field(default_factory=list)


class AuditEventItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    action: str
    entity_type: str
    entity_id: int | None
    username: str
    user_role: str
    details: dict[str, Any] | None = None
    created_at: datetime


class AuditReportResponse(BaseModel):
    total_events: int
    events: list[AuditEventItem] = Field(default_factory=list)
