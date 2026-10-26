from datetime import date, datetime

from pydantic import BaseModel, Field


class ActiveQuarterSummary(BaseModel):
    id: int
    financial_year: str
    quarter: str
    start_date: date
    end_date: date
    grading_start_date: date | None = None
    grading_end_date: date | None = None
    is_grading_open: bool
    days_remaining: int | None = None
    window_status: str = "Not Opened"


class AuditActivityItem(BaseModel):
    id: int
    action: str
    entity_type: str
    created_at: datetime
    user_name: str | None = None


class GradeDistribution(BaseModel):
    grade_a: int = 0
    grade_b: int = 0
    grade_c: int = 0
    grade_d: int = 0
    not_payable: int = 0


class ManagerProgressItem(BaseModel):
    manager_id: int | None = None  # None for the "Unassigned" bucket
    manager_name: str
    total_employees: int = 0
    graded: int = 0
    pending: int = 0
    completion_percentage: float = 0.0
    last_reminded_at: datetime | None = None


class QuarterWindowItem(BaseModel):
    quarter_name: str
    period_label: str
    status: str  # "Open" | "Scheduled" | "Not Opened" | "Upcoming" | "Closed"


class DashboardSummaryResponse(BaseModel):
    role: str
    user_full_name: str
    total_employees: int = 0
    active_quarter: ActiveQuarterSummary | None = None
    graded_count: int = 0
    pending_grade_count: int = 0
    not_payable_count: int = 0
    completion_percentage: float = 0.0
    pending_percentage: float = 0.0
    active_policy_version: str | None = None
    grade_distribution: GradeDistribution = Field(default_factory=GradeDistribution)
    manager_progress: list[ManagerProgressItem] = Field(default_factory=list)
    quarter_windows: list[QuarterWindowItem] = Field(default_factory=list)
    recent_activity: list[AuditActivityItem] = Field(default_factory=list)


class ManagerDrillDownEmployee(BaseModel):
    employee_id: int
    eid: str
    employee_name: str
    joining_date: date | None = None
    status: str  # "Submitted" | "Draft" | "Not Started"
    grade: str | None = None
    not_payable_reason: str | None = None
    graded_at: datetime | None = None


class ManagerDrillDownResponse(BaseModel):
    manager_id: int | None = None
    manager_name: str
    manager_email: str | None = None
    quarter_id: int | None = None
    quarter_label: str
    total_employees: int = 0
    graded_count: int = 0
    draft_count: int = 0
    not_started_count: int = 0
    completion_percentage: float = 0.0
    last_reminded_at: datetime | None = None
    grade_distribution: GradeDistribution = Field(default_factory=GradeDistribution)
    employees: list[ManagerDrillDownEmployee] = Field(default_factory=list)
