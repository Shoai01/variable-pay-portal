from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field


class ManagerOption(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str | None = None


class EmployeeCreate(BaseModel):
    eid: str = Field(
        ..., min_length=1, max_length=50, description="Unique Employee ID (e.g. AE-1026)"
    )
    employee_name: str = Field(
        ..., min_length=1, max_length=100, description="Full Name of the employee"
    )
    joining_date: date = Field(..., description="Date of joining")
    manager_id: int | None = Field(default=None, description="Optional reporting manager user ID")
    raw_manager_name: str | None = Field(
        default=None, max_length=100, description="Optional text manager name"
    )
    is_active: bool = Field(default=True, description="Whether employee is currently active")


class EmployeeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    eid: str
    employee_name: str
    joining_date: date
    resignation_date: date | None = None
    exit_date: date | None = None
    manager_id: int | None = None
    manager_name: str | None = None
    raw_manager_name: str | None = None
    is_active: bool
    created_at: datetime
    updated_at: datetime


class EmployeeSummaryCounters(BaseModel):
    total: int
    active: int
    inactive: int


class EmployeeListResponse(BaseModel):
    items: list[EmployeeResponse]
    total: int
    page: int
    page_size: int
    total_pages: int
    summary: EmployeeSummaryCounters
