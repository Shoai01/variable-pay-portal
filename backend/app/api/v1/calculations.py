"""Variable Pay Calculations API Router.

Stage 5 Implementation: Runs deterministic payout calculations using approved
policy rules, weightings, and proration formulas.
"""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.api.v1.auth import get_current_user, require_csrf
from app.core.errors import ForbiddenError
from app.db.models.user import User
from app.schemas.calculation import (
    CalculationPreviewRequest,
    CalculationPreviewResponse,
    CalculationRunRequest,
    CalculationRunResponse,
    PayoutCalculationListResponse,
)
from app.services.calculation_service import (
    compute_calculation_preview,
    execute_calculation_run,
    get_calculations_for_quarter,
)

router = APIRouter(prefix="/calculations", tags=["calculations"])


def require_payroll(user: User = Depends(get_current_user)) -> User:
    if user.role != "Payroll":
        raise ForbiddenError(
            "Access denied: Variable pay calculations are strictly restricted to the Payroll role."
        )
    return user


@router.get("/preview", response_model=CalculationPreviewResponse)
def preview_calculations_get(
    quarter_id: int = Query(..., gt=0, description="Quarter identifier to preview."),
    db: Session = Depends(get_db),
    user: User = Depends(require_payroll),
) -> CalculationPreviewResponse:
    """Preview variable pay payout calculations for a quarter (dry run, read only)."""
    return compute_calculation_preview(db=db, quarter_id=quarter_id)


@router.post("/preview", response_model=CalculationPreviewResponse)
def preview_calculations_post(
    req: CalculationPreviewRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_payroll),
) -> CalculationPreviewResponse:
    """Preview variable pay payout calculations for a quarter (dry run, read only)."""
    return compute_calculation_preview(db=db, quarter_id=req.quarter_id)


@router.post("/run", response_model=CalculationRunResponse)
def execute_run(
    req: CalculationRunRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_payroll),
    _: None = Depends(require_csrf),
) -> CalculationRunResponse:
    """Execute and commit quarterly variable pay calculations to the database with audit logs."""
    return execute_calculation_run(
        db=db,
        user=user,
        quarter_id=req.quarter_id,
        notes=req.notes,
    )


@router.get("", response_model=PayoutCalculationListResponse)
def get_calculations(
    quarter_id: int = Query(..., gt=0, description="Quarter identifier to fetch committed records for."),
    db: Session = Depends(get_db),
    user: User = Depends(require_payroll),
) -> PayoutCalculationListResponse:
    """Retrieve committed payout calculation results for a quarter."""
    return get_calculations_for_quarter(db=db, quarter_id=quarter_id)
