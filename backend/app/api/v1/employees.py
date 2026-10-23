from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.api.v1.auth import get_current_user
from app.db.models.user import User
from app.schemas.employee import EmployeeListResponse
from app.services.employee_service import list_employees

router = APIRouter(prefix="/employees", tags=["employees"])


@router.get("", response_model=EmployeeListResponse)
def get_employees(
    search: str | None = Query(default=None, max_length=100),
    is_active: bool | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> EmployeeListResponse:
    """List employees with search, active status filter, and pagination.
    Managers are strictly scoped to their own direct reports on the backend.
    """
    return list_employees(
        db=db,
        user=user,
        search=search,
        is_active=is_active,
        page=page,
        page_size=page_size,
    )
