from datetime import date

from pydantic import BaseModel, Field

from app.schemas.dashboard import GradeDistribution, QuarterWindowItem
from app.schemas.grading import QuarterResponse


class QuarterOption(BaseModel):
    id: int
    label: str  # e.g. "FY27 Q1"
    status: str  # grading window status, see QuarterResponse.status
    is_current: bool = False
    is_future: bool = False


class ManagerTeamStatus(BaseModel):
    total: int = 0
    submitted: int = 0
    draft: int = 0
    not_started: int = 0
    not_payable: int = 0
    completion_percentage: float = 0.0


class QuarterTrendItem(BaseModel):
    quarter_id: int
    label: str
    total: int = 0
    submitted: int = 0
    completion_percentage: float = 0.0
    grade_distribution: GradeDistribution = Field(default_factory=GradeDistribution)


class ManagerDashboardResponse(BaseModel):
    manager_name: str
    quarter: QuarterResponse | None = None
    available_quarters: list[QuarterOption] = Field(default_factory=list)
    team: ManagerTeamStatus = Field(default_factory=ManagerTeamStatus)
    grade_distribution: GradeDistribution = Field(default_factory=GradeDistribution)
    trend: list[QuarterTrendItem] = Field(default_factory=list)
    quarter_windows: list[QuarterWindowItem] = Field(default_factory=list)


class PendingEmployeeItem(BaseModel):
    employee_id: int
    eid: str
    employee_name: str
    joining_date: date
    status: str  # "Draft" | "Not Started"
    draft_grade: str | None = None


class PendingEmployeeListResponse(BaseModel):
    items: list[PendingEmployeeItem]
    total: int
    page: int
    page_size: int
    total_pages: int
