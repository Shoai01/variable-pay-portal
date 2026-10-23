from datetime import date
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class SalaryRecordItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    employee_id: int
    eid: str
    employee_name: str
    financial_year: str
    salary_amount: Decimal
    increment_percentage: Decimal | None = None
    effective_date: date


class EmployeeSalaryProgression(BaseModel):
    employee_id: int
    eid: str
    employee_name: str
    joining_date: date
    manager_name: str | None = None
    fy24_salary: Decimal | None = None
    fy24_increment: Decimal | None = None
    fy25_salary: Decimal | None = None
    fy25_increment: Decimal | None = None
    fy26_salary: Decimal | None = None
    fy26_increment: Decimal | None = None
    latest_salary: Decimal | None = None
    cumulative_growth_percentage: Decimal | None = None


class SalaryHistorySummary(BaseModel):
    total_employees_recorded: int = 0
    average_increment_percentage: Decimal | None = None
    latest_financial_year: str = "FY26"
    total_payroll_base: Decimal = Decimal("0.00")


class SalaryHistoryListResponse(BaseModel):
    items: list[EmployeeSalaryProgression]
    total: int
    page: int
    page_size: int
    total_pages: int
    summary: SalaryHistorySummary
    available_financial_years: list[str] = Field(default_factory=list)
