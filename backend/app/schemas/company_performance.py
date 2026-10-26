from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class CompanyPerformanceBase(BaseModel):
    quarter_id: int = Field(..., description="Target quarter ID")
    performance_percentage: Decimal = Field(
        ...,
        ge=Decimal("0.00"),
        le=Decimal("500.00"),
        description="Company achievement percentage (e.g. 100.00 for 100%)",
    )
    effective_date: date = Field(..., description="Effective date for this performance value")
    remarks: str | None = Field(
        default=None, max_length=255, description="Auditable business remarks"
    )


class CompanyPerformanceCreate(CompanyPerformanceBase):
    pass


class CompanyPerformanceUpdate(BaseModel):
    performance_percentage: Decimal | None = Field(
        default=None,
        ge=Decimal("0.00"),
        le=Decimal("500.00"),
        description="Updated company achievement percentage",
    )
    effective_date: date | None = Field(default=None, description="Updated effective date")
    remarks: str | None = Field(
        default=None, max_length=255, description="Auditable business remarks"
    )


class CompanyPerformanceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    quarter_id: int
    financial_year: str
    quarter: str
    quarter_start_date: date
    quarter_end_date: date
    is_current_quarter: bool
    performance_percentage: Decimal
    effective_date: date
    remarks: str | None
    created_at: datetime
    updated_at: datetime


class CompanyPerformanceSummary(BaseModel):
    total_entries: int
    average_performance: Decimal | None = None
    latest_performance: Decimal | None = None
    current_quarter_performance: Decimal | None = None


class CompanyPerformanceListResponse(BaseModel):
    items: list[CompanyPerformanceResponse]
    summary: CompanyPerformanceSummary
