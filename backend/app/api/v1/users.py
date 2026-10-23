from datetime import UTC, datetime

from fastapi import APIRouter, Depends, File, Query, Response, UploadFile
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.api.v1.auth import get_current_user, require_csrf
from app.core.config import Settings, get_settings
from app.core.errors import ForbiddenError
from app.db.models.user import User
from app.schemas.manager_import import (
    ExportCredentialsRequest,
    ManagerCommitRequest,
    ManagerCommitResponse,
    ManagerImportPreviewResponse,
)
from app.schemas.user import (
    ResetPasswordRequest,
    UserCreate,
    UserListResponse,
    UserResponse,
    UserUpdate,
)
from app.services.manager_import_service import (
    commit_manager_import,
    generate_credentials_workbook_bytes,
    generate_manager_template_bytes,
    parse_and_validate_manager_import,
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


@router.get("/import-managers/template")
def get_manager_template(
    admin: User = Depends(require_admin),
) -> Response:
    """Download a standardized Excel template for bulk manager provisioning."""
    excel_bytes = generate_manager_template_bytes()
    return Response(
        content=excel_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": 'attachment; filename="manager_import_template.xlsx"',
        },
    )


@router.post("/import-managers/preview", response_model=ManagerImportPreviewResponse)
async def preview_manager_import(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
    _: None = Depends(require_csrf),
) -> ManagerImportPreviewResponse:
    """Parse and validate an uploaded manager spreadsheet (.xlsx, .csv)."""
    file_bytes = await file.read()
    return parse_and_validate_manager_import(file_bytes, file.filename or "upload.xlsx", db)


@router.post("/import-managers/commit", response_model=ManagerCommitResponse)
def commit_manager_bulk_import(
    req: ManagerCommitRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
    settings: Settings = Depends(get_settings),
    _: None = Depends(require_csrf),
) -> ManagerCommitResponse:
    """Provision manager accounts, generate initial credentials, and link assigned employees."""
    return commit_manager_import(db, req.rows, admin.id, settings)


@router.post("/import-managers/export-credentials")
def export_manager_credentials(
    req: ExportCredentialsRequest,
    admin: User = Depends(require_admin),
    _: None = Depends(require_csrf),
) -> Response:
    """Generate and stream a styled Excel workbook containing manager login credentials."""
    excel_bytes = generate_credentials_workbook_bytes(req.managers)
    timestamp = datetime.now(UTC).strftime("%Y%m%d_%H%M%S")
    return Response(
        content=excel_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": f'attachment; filename="manager_credentials_{timestamp}.xlsx"',
        },
    )


@router.get("", response_model=UserListResponse)
def get_users(
    search: str | None = Query(default=None, max_length=100),
    role: str | None = Query(default=None),
    is_active: bool | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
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
