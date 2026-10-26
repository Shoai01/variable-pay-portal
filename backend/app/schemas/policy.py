from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class GradeRuleItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int | None = None
    grade: str
    payout_percentage: Decimal
    is_active: bool = True


class PolicyVersionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    version: str
    name: str
    description: str | None = None
    effective_from: date
    effective_to: date | None = None
    status: str
    individual_weight_percentage: Decimal
    company_weight_percentage: Decimal
    target_variable_percentage: Decimal
    proration_method: str
    resigned_employee_eligible: bool
    created_by: int
    creator_name: str | None = None
    created_at: datetime
    updated_at: datetime
    grade_rules: list[GradeRuleItem] = Field(default_factory=list)


class CreatePolicyRequest(BaseModel):
    version: str
    name: str = "Corporate Variable Pay Policy"
    description: str | None = None
    effective_from: date
    effective_to: date | None = None
    individual_weight_percentage: Decimal = Decimal("80.00")
    company_weight_percentage: Decimal = Decimal("20.00")
    target_variable_percentage: Decimal = Decimal("10.00")
    proration_method: str = "calendar_days"
    resigned_employee_eligible: bool = False
    grade_rules: list[GradeRuleItem] | None = None

    @model_validator(mode="after")
    def validate_weights(self) -> "CreatePolicyRequest":
        if self.individual_weight_percentage < 0 or self.company_weight_percentage < 0:
            raise ValueError("Component weights must be non-negative numbers.")
        total_weight = self.individual_weight_percentage + self.company_weight_percentage
        if total_weight != Decimal("100.00") and total_weight != Decimal("100"):
            raise ValueError(
                f"Individual weight ({self.individual_weight_percentage}%) and Company weight "
                f"({self.company_weight_percentage}%) must sum to exactly 100%."
            )
        if self.target_variable_percentage < 0:
            raise ValueError("Target variable percentage must be non-negative.")
        if self.proration_method not in ("calendar_days", "working_days", "none"):
            raise ValueError("Proration method must be calendar_days, working_days, or none.")
        if self.effective_to and self.effective_to < self.effective_from:
            raise ValueError("Effective to date cannot precede effective from date.")
        return self


class UpdatePolicyRequest(BaseModel):
    name: str | None = None
    description: str | None = None
    effective_from: date | None = None
    effective_to: date | None = None
    individual_weight_percentage: Decimal | None = None
    company_weight_percentage: Decimal | None = None
    target_variable_percentage: Decimal | None = None
    proration_method: str | None = None
    resigned_employee_eligible: bool | None = None
    grade_rules: list[GradeRuleItem] | None = None

    @model_validator(mode="after")
    def validate_weights(self) -> "UpdatePolicyRequest":
        if self.individual_weight_percentage is not None and self.company_weight_percentage is not None:
            if self.individual_weight_percentage < 0 or self.company_weight_percentage < 0:
                raise ValueError("Component weights must be non-negative numbers.")
            total_weight = self.individual_weight_percentage + self.company_weight_percentage
            if total_weight != Decimal("100.00") and total_weight != Decimal("100"):
                raise ValueError(
                    f"Individual weight ({self.individual_weight_percentage}%) and Company weight "
                    f"({self.company_weight_percentage}%) must sum to exactly 100%."
                )
        if self.target_variable_percentage is not None and self.target_variable_percentage < 0:
            raise ValueError("Target variable percentage must be non-negative.")
        if (
            self.effective_from
            and self.effective_to
            and self.effective_to < self.effective_from
        ):
            raise ValueError("Effective to date cannot precede effective from date.")
        return self


class PolicyListResponse(BaseModel):
    items: list[PolicyVersionResponse]
    total: int
    active_policy: PolicyVersionResponse | None = None
