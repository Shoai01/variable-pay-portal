from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

GradeOption = Literal["Grade A", "Grade B", "Grade C", "Not Payable"]
GradeStatus = Literal["Draft", "Submitted"]

# Default grading window length in calendar days, counting the first and last day.
DEFAULT_WINDOW_DAYS = 20


WindowStatus = Literal["Upcoming", "Not Opened", "Scheduled", "Open", "Closed"]


class QuarterResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    financial_year: str
    quarter: str
    start_date: date
    end_date: date
    # Null until Payroll opens a grading window for the quarter.
    grading_start_date: date | None = None
    grading_end_date: date | None = None
    window_opened_at: datetime | None = None
    window_closed_at: datetime | None = None
    # Today's date in the business time zone; the UI uses it instead of the browser clock.
    today: date
    # True for the quarter whose period contains today (business time zone).
    is_current: bool = False
    is_window_open: bool
    # Whole days left including today; only set while the window is open.
    days_remaining: int | None = None
    status: WindowStatus = "Not Opened"
    is_future: bool = False
    default_window_days: int = DEFAULT_WINDOW_DAYS


class OpenWindowRequest(BaseModel):
    """Dates are optional: start defaults to today and end to a 20 day window from start."""

    start_date: date | None = None
    end_date: date | None = None


class GradingWindowResponse(BaseModel):
    quarter: QuarterResponse
    managers_notified: int
    message: str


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
    grade_revision: int | None = None
    reopen_comment: str | None = None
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


class GradeReopenRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    revision: Annotated[int, Field(strict=True, ge=0)]
    comment: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]

    @field_validator("comment")
    @classmethod
    def reject_null_character(cls, value: str) -> str:
        if "\x00" in value:
            raise ValueError("The comment contains an invalid character.")
        return value


class GradeReopenResponse(BaseModel):
    quarter_id: int
    employee_id: int
    status: Literal["Reopened"] = "Reopened"
    message: str
