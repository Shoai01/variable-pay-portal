from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.api.v1.auth import get_current_user, require_csrf
from app.core.config import Settings, get_settings
from app.db.models.user import User
from app.schemas.notifications import (
    GradingAlertItem,
    PendingManagerItem,
    SendReminderRequest,
    SendReminderResponse,
)
from app.services.notification_service import (
    get_active_grading_alerts,
    get_pending_managers_summary,
    send_grading_reminders,
)

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("/alerts", response_model=list[GradingAlertItem])
def get_alerts(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[GradingAlertItem]:
    """Retrieve operational grading deadline alerts for the current user."""
    return get_active_grading_alerts(db=db, user=user)


@router.get("/pending-managers", response_model=list[PendingManagerItem])
def get_pending_managers(
    quarter_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[PendingManagerItem]:
    """Retrieve managers with pending grades for Payroll."""
    return get_pending_managers_summary(db=db, user=user, quarter_id=quarter_id)


@router.post("/send-reminders", response_model=SendReminderResponse)
def dispatch_reminders(
    request: SendReminderRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
    _: None = Depends(require_csrf),
) -> SendReminderResponse:
    """Dispatch Payroll reminders for pending grades."""
    return send_grading_reminders(db=db, user=user, request=request, settings=settings)
