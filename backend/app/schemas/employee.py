from datetime import date, datetime

from pydantic import BaseModel, ConfigDict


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
