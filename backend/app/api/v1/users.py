from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.api.v1.auth import get_current_user, require_csrf
from app.core.errors import ForbiddenError
from app.db.models.user import User
from app.schemas.user import (
    ResetPasswordRequest,
    UserCreate,
    UserListResponse,
    UserResponse,
    UserUpdate,
)
from app.services.user_service import (
    create_user,
    get_user_by_id,
    list_users,
    reset_user_password,
    update_user,
)

router = APIRouter(prefix="/users", tags=["users"])


def require_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != "Admin":
        raise ForbiddenError("Administrator access is required to manage users.")
    return user


@router.get("", response_model=UserListResponse)
def get_users(
    search: str | None = Query(default=None, max_length=100),
    role: str | None = Query(default=None),
    is_active: bool | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> UserListResponse:
    """List portal users with filters and summary counters (Admin only)."""
    return list_users(
        db=db,
        search=search,
        role=role,
        is_active=is_active,
        page=page,
        page_size=page_size,
    )


@router.post("", response_model=UserResponse, status_code=201)
def add_user(
    req: UserCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
    _: None = Depends(require_csrf),
) -> UserResponse:
    """Create a new user with initial credentials (Admin only)."""
    new_user = create_user(db=db, req=req, actor_id=admin.id)
    return UserResponse.model_validate(new_user)


@router.get("/{user_id}", response_model=UserResponse)
def get_user(
    user_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> UserResponse:
    """Retrieve user details by ID (Admin only)."""
    user = get_user_by_id(db, user_id)
    return UserResponse.model_validate(user)


@router.patch("/{user_id}", response_model=UserResponse)
def modify_user(
    user_id: int,
    req: UserUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
    _: None = Depends(require_csrf),
) -> UserResponse:
    """Update profile, role, or active status (Admin only)."""
    updated = update_user(db=db, user_id=user_id, req=req, actor_id=admin.id)
    return UserResponse.model_validate(updated)


@router.post("/{user_id}/reset-password")
def reset_password(
    user_id: int,
    req: ResetPasswordRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
    _: None = Depends(require_csrf),
) -> dict[str, str]:
    """Reset user password and immediately revoke active sessions (Admin only)."""
    reset_user_password(db=db, user_id=user_id, new_password=req.new_password, actor_id=admin.id)
    return {"status": "ok", "message": "Password successfully reset and sessions revoked."}
