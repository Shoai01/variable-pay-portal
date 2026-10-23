from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.api.v1.auth import get_current_user
from app.db.models.user import User
from app.schemas.company_performance import (
    CompanyPerformanceCreate,
    CompanyPerformanceListResponse,
    CompanyPerformanceResponse,
    CompanyPerformanceUpdate,
)
from app.services.company_performance_service import (
    create_company_performance,
    delete_company_performance,
    list_company_performance,
    update_company_performance,
)

router = APIRouter(prefix="/company-performance", tags=["company-performance"])


@router.get("", response_model=CompanyPerformanceListResponse)
def get_all_company_performance(
    financial_year: str | None = Query(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> CompanyPerformanceListResponse:
    """Retrieve company performance milestones, optionally filtered by financial year."""
    return list_company_performance(db=db, user=user, financial_year=financial_year)


@router.post("", response_model=CompanyPerformanceResponse, status_code=status.HTTP_201_CREATED)
def create_performance_entry(
    data: CompanyPerformanceCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> CompanyPerformanceResponse:
    """Create a new quarterly company performance entry."""
    return create_company_performance(db=db, user=user, data=data)


@router.put("/{record_id}", response_model=CompanyPerformanceResponse)
def update_performance_entry(
    record_id: int,
    data: CompanyPerformanceUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> CompanyPerformanceResponse:
    """Update an existing company performance entry."""
    return update_company_performance(db=db, user=user, record_id=record_id, data=data)


@router.delete("/{record_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_performance_entry(
    record_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    """Delete an unlinked company performance entry."""
    delete_company_performance(db=db, user=user, record_id=record_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
