from datetime import date, datetime

from pydantic import BaseModel, Field


class ActiveQuarterSummary(BaseModel):
    id: int
    financial_year: str
    quarter: str
    start_date: date
    end_date: date
    grading_start_date: date
    grading_end_date: date
    is_grading_open: bool
    days_remaining: int | None = None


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
    manager_name: str
    total_employees: int = 0
    graded: int = 0
    pending: int = 0
    completion_percentage: float = 0.0


class QuarterWindowItem(BaseModel):
    quarter_name: str
    period_label: str
    status: str  # "Open" | "Upcoming" | "Closed"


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
