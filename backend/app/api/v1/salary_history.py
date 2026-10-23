from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.api.v1.auth import get_current_user
from app.db.models.user import User
from app.schemas.salary_history import SalaryHistoryListResponse
from app.services.history_service import get_salary_history_progression

router = APIRouter(prefix="/salary-history", tags=["salary-history"])


@router.get("", response_model=SalaryHistoryListResponse)
def get_salary_history(
    search: str | None = Query(default=None, max_length=100),
    financial_year: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> SalaryHistoryListResponse:
    """Retrieve employee salary progression for the last 3 financial years."""
    return get_salary_history_progression(
        db=db,
        user=user,
        search=search,
        financial_year=financial_year,
        page=page,
        page_size=page_size,
    )
