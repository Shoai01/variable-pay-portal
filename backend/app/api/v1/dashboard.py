from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.api.v1.auth import get_current_user
from app.db.models.user import User
from app.schemas.dashboard import DashboardSummaryResponse, ManagerDrillDownResponse
from app.schemas.manager_dashboard import (
    ManagerDashboardResponse,
    PendingEmployeeListResponse,
)
from app.services.dashboard_service import get_dashboard_summary, get_manager_drilldown
from app.services.manager_dashboard_service import (
    PendingStatusFilter,
    get_manager_dashboard,
    list_pending_employees,
)

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/summary", response_model=DashboardSummaryResponse)
def summary(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> DashboardSummaryResponse:
    """Retrieve operational summary metrics scoped by the authenticated user's role."""
    return get_dashboard_summary(db, user)


@router.get("/manager", response_model=ManagerDashboardResponse)
def manager_dashboard(
    quarter_id: int | None = Query(default=None, ge=1),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ManagerDashboardResponse:
    """Team status, grade distribution and quarter trend for the signed-in manager."""
    return get_manager_dashboard(db, user, quarter_id)


@router.get("/manager/pending-employees", response_model=PendingEmployeeListResponse)
def manager_pending_employees(
    quarter_id: int | None = Query(default=None, ge=1),
    status: PendingStatusFilter = Query(default="all"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> PendingEmployeeListResponse:
    """The manager's direct reports who still need a submitted grade for the quarter."""
    return list_pending_employees(db, user, quarter_id, status, page, page_size)


@router.get("/managers/{manager_id}/drilldown", response_model=ManagerDrillDownResponse)
def manager_drilldown(
    manager_id: int,
    quarter_id: int | None = Query(default=None, ge=1),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ManagerDrillDownResponse:
    """Retrieve detailed direct-report grading status for a specific manager (0 for unassigned)."""
    return get_manager_drilldown(db, user, manager_id, quarter_id)

