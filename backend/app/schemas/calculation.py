from datetime import datetime
from decimal import Decimal
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class CalculationPreviewRequest(BaseModel):
    quarter_id: int = Field(..., gt=0, description="Quarter identifier to preview calculations for.")


class CalculationRunRequest(BaseModel):
    quarter_id: int = Field(..., gt=0, description="Quarter identifier to execute calculations for.")
    notes: str | None = Field(default=None, max_length=255, description="Optional audit notes for run.")


class CalculationItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    employee_id: int
    eid: str
    employee_name: str
    quarter_id: int
    quarter_label: str
    policy_version_id: int
    policy_version: str
    base_salary: Decimal
    eligible_amount: Decimal
    grade: str | None = None
    grade_factor: Decimal | None = None
    company_factor: Decimal | None = None
    performance_factor: Decimal | None = None
    proration_factor: Decimal | None = None
    active_days: int = 0
    total_quarter_days: int = 0
    calculated_amount: Decimal
    status: str
    reason: str | None = None
    warnings: list[str] = Field(default_factory=list)


class CalculationSummary(BaseModel):
    quarter_id: int
    quarter_label: str
    policy_version: str
    individual_weight_percentage: Decimal
    company_weight_percentage: Decimal
    target_variable_percentage: Decimal
    proration_method: str
    company_performance_percentage: Decimal | None = None
    has_company_performance: bool = False
    total_employees: int
    calculated_count: int
    excluded_count: int
    pending_count: int
    total_payout_amount: Decimal
    average_payout_amount: Decimal


class CalculationPreviewResponse(BaseModel):
    summary: CalculationSummary
    items: list[CalculationItem]


class CalculationRunResponse(BaseModel):
    message: str
    quarter_id: int
    records_committed: int
    total_payout_amount: Decimal
    summary: CalculationSummary


class PayoutCalculationRecord(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    employee_id: int
    eid: str
    employee_name: str
    quarter_id: int
    quarter_label: str
    policy_version_id: int
    policy_version: str
    eligible_amount: Decimal
    grade_factor: Decimal | None = None
    company_factor: Decimal | None = None
    performance_factor: Decimal | None = None
    proration_factor: Decimal | None = None
    calculated_amount: Decimal
    status: str
    input_snapshot: dict[str, Any]
    calculated_by: int
    calculated_by_name: str | None = None
    created_at: datetime


class PayoutCalculationListResponse(BaseModel):
    summary: CalculationSummary | None = None
    records: list[PayoutCalculationRecord]
