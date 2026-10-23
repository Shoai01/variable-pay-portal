from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

GradeOption = Literal["Grade A", "Grade B", "Grade C", "Not Payable"]
GradeStatus = Literal["Draft", "Submitted"]


class QuarterResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    financial_year: str
    quarter: str
    start_date: date
    end_date: date
    grading_start_date: date
    grading_end_date: date
    is_active: bool
    is_window_open: bool
    days_remaining: int | None = None


class HistoricalQuarterGrade(BaseModel):
    quarter_label: str  # e.g., "FY26 Q4"
    grade: str | None = None


class EmployeeGradingItem(BaseModel):
    employee_id: int
    eid: str
    employee_name: str
    joining_date: date
    manager_id: int | None = None
    manager_name: str | None = None
    current_grade_id: int | None = None
    grade: str | None = None
    not_payable_reason: str | None = None
    status: str = "Unassigned"
    history: list[HistoricalQuarterGrade] = Field(default_factory=list)


class GradingStats(BaseModel):
    total_employees: int = 0
    submitted_count: int = 0
    draft_count: int = 0
    unassigned_count: int = 0


class GradingSheetResponse(BaseModel):
    quarter: QuarterResponse
    employees: list[EmployeeGradingItem]
    stats: GradingStats
    can_submit: bool
    available_quarters: list[QuarterResponse] = Field(default_factory=list)


class GradeItemInput(BaseModel):
    employee_id: int
    grade: GradeOption | None = None
    not_payable_reason: str | None = None


class GradeSaveRequest(BaseModel):
    quarter_id: int
    status: GradeStatus = "Draft"
    items: list[GradeItemInput] = Field(default_factory=list)


class GradeSaveResponse(BaseModel):
    quarter_id: int
    saved_count: int
    status: str
    message: str
