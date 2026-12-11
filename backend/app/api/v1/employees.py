from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.api.v1.auth import get_current_user, require_csrf
from app.core.errors import ForbiddenError
from app.db.models.user import User
from app.schemas.employee import (
    EmployeeCreate,
    EmployeeListResponse,
    EmployeeResponse,
    ManagerOption,
)
from app.services.employee_service import (
    create_single_employee,
    list_active_managers,
    list_employees,
)

router = APIRouter(prefix="/employees", tags=["employees"])


def require_payroll(user: User = Depends(get_current_user)) -> User:
    if user.role != "Payroll":
        raise ForbiddenError(
            "Access denied: Employee enrollment is restricted to the Payroll role."
        )
    return user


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


@router.get("/managers", response_model=list[ManagerOption])
def get_manager_options(
    db: Session = Depends(get_db),
    user: User = Depends(require_payroll),
) -> list[ManagerOption]:
    """Retrieve list of active managers for employee reporting alignment."""
    return list_active_managers(db)


@router.post("", response_model=EmployeeResponse, status_code=201)
def enroll_employee(
    req: EmployeeCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_payroll),
    _: None = Depends(require_csrf),
) -> EmployeeResponse:
    """Enroll a single employee directly without spreadsheet import."""
    return create_single_employee(db=db, req=req, actor_id=user.id)
