from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.api.v1.auth import get_current_user, require_csrf
from app.core.errors import ForbiddenError
from app.db.models.user import User
from app.schemas.grading import (
    GradeReopenRequest,
    GradeReopenResponse,
    GradeSaveRequest,
    GradeSaveResponse,
    GradingSheetResponse,
    GradingWindowResponse,
    OpenWindowRequest,
    QuarterResponse,
)
from app.services.grading_service import (
    get_grading_sheet,
    reopen_employee_grade,
    save_employee_grades,
)
from app.services.quarter_service import (
    close_grading_window,
    list_quarters,
    open_grading_window,
)

router = APIRouter(prefix="/grading", tags=["grading"])


@router.get("/quarters", response_model=list[QuarterResponse])
def get_quarters(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[QuarterResponse]:
    """Retrieve all financial quarters with grading window status (Managers and Payroll)."""
    if user.role not in ("Manager", "Payroll"):
        raise ForbiddenError("Quarters are available to Managers and Payroll only.")
    return list_quarters(db=db)


@router.post("/quarters/{quarter_id}/window/open", response_model=GradingWindowResponse)
def open_window(
    quarter_id: int,
    req: OpenWindowRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    _: None = Depends(require_csrf),
) -> GradingWindowResponse:
    """Open or re-date a grading window (Payroll and Admin). Defaults to 20 days from today."""
    return open_grading_window(db=db, user=user, quarter_id=quarter_id, request=req)


@router.post("/quarters/{quarter_id}/window/close", response_model=GradingWindowResponse)
def close_window(
    quarter_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    _: None = Depends(require_csrf),
) -> GradingWindowResponse:
    """Close an open or scheduled grading window immediately (Payroll and Admin)."""
    return close_grading_window(db=db, user=user, quarter_id=quarter_id)


@router.get("/sheet", response_model=GradingSheetResponse)
def get_sheet(
    quarter_id: int | None = Query(default=None, description="Quarter ID filter"),
    manager_id: int | None = Query(
        default=None, description="Filter by manager ID (Admin/Payroll only)"
    ),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> GradingSheetResponse:
    """Retrieve grading sheet with manager scoping and 4-quarter history."""
    return get_grading_sheet(
        db=db,
        user=user,
        quarter_id=quarter_id,
        manager_id=manager_id,
    )


@router.post("/save", response_model=GradeSaveResponse)
def save_grades(
    req: GradeSaveRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    _: None = Depends(require_csrf),
) -> GradeSaveResponse:
    """Save employee performance grades as Draft or Submitted with audit history."""
    return save_employee_grades(
        db=db,
        user=user,
        request=req,
    )


@router.post(
    "/quarters/{quarter_id}/employees/{employee_id}/reopen", response_model=GradeReopenResponse
)
def reopen_grade(
    quarter_id: Annotated[int, Path(gt=0)],
    employee_id: Annotated[int, Path(gt=0)],
    req: GradeReopenRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    _: None = Depends(require_csrf),
) -> GradeReopenResponse:
    """Reopen one submitted grade for correction by the assigned Manager."""
    return reopen_employee_grade(db, user, quarter_id, employee_id, req)
