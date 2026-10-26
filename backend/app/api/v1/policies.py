from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.api.v1.auth import get_current_user, require_csrf
from app.core.errors import ForbiddenError
from app.db.models.user import User
from app.schemas.policy import (
    CreatePolicyRequest,
    PolicyListResponse,
    PolicyVersionResponse,
    UpdatePolicyRequest,
)
from app.services.policy_service import (
    activate_policy,
    create_policy,
    get_active_policy,
    get_policy,
    list_policies,
    update_policy,
)

router = APIRouter(prefix="/policies", tags=["policies"])


def require_payroll(user: User = Depends(get_current_user)) -> User:
    if user.role != "Payroll":
        raise ForbiddenError("Access denied: Policy management is restricted to the Payroll role.")
    return user


@router.get("/active", response_model=PolicyVersionResponse)
def get_current_active_policy(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> PolicyVersionResponse:
    """Retrieve the currently active variable pay policy (Payroll and Managers)."""
    return get_active_policy(db)


@router.get("", response_model=PolicyListResponse)
def get_all_policies(
    db: Session = Depends(get_db),
    user: User = Depends(require_payroll),
) -> PolicyListResponse:
    """List all policy versions (Draft, Active, Inactive) for the Payroll role."""
    return list_policies(db)


@router.get("/{policy_id}", response_model=PolicyVersionResponse)
def get_policy_by_id(
    policy_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_payroll),
) -> PolicyVersionResponse:
    """Retrieve specific policy version details."""
    return get_policy(db, policy_id)


@router.post("", response_model=PolicyVersionResponse, status_code=201)
def create_new_policy(
    req: CreatePolicyRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_payroll),
    _: None = Depends(require_csrf),
) -> PolicyVersionResponse:
    """Create a new Draft policy version."""
    return create_policy(db, user, req)


@router.put("/{policy_id}", response_model=PolicyVersionResponse)
def update_draft_policy(
    policy_id: int,
    req: UpdatePolicyRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_payroll),
    _: None = Depends(require_csrf),
) -> PolicyVersionResponse:
    """Update a Draft policy version."""
    return update_policy(db, user, policy_id, req)


@router.post("/{policy_id}/activate", response_model=PolicyVersionResponse)
def activate_policy_version(
    policy_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_payroll),
    _: None = Depends(require_csrf),
) -> PolicyVersionResponse:
    """Activate a policy version, archiving previously active policies to Inactive."""
    return activate_policy(db, user, policy_id)
