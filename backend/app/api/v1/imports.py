from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.api.v1.auth import get_current_user, require_csrf
from app.core.errors import BadRequestError, ForbiddenError
from app.db.models.user import User
from app.schemas.import_schema import (
    ImportCommitRequest,
    ImportCommitResponse,
    ImportPreviewResponse,
)
from app.services.import_service import (
    commit_employee_import,
    parse_and_validate_import,
)

router = APIRouter(prefix="/imports", tags=["imports"])


def require_payroll_or_admin(user: User = Depends(get_current_user)) -> User:
    if user.role not in ("Admin", "Payroll"):
        raise ForbiddenError("Only Payroll specialists and Administrators can import employees.")
    return user


@router.post("/preview", response_model=ImportPreviewResponse)
async def preview_import(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(require_payroll_or_admin),
) -> ImportPreviewResponse:
    """Upload an Excel (.xlsx) or CSV file and return a row-by-row validation preview."""
    if not file.filename:
        raise BadRequestError("Filename is missing.")

    file_bytes = await file.read()
    return parse_and_validate_import(
        file_bytes=file_bytes,
        filename=file.filename,
        db=db,
    )


@router.post("/commit", response_model=ImportCommitResponse)
def commit_import(
    req: ImportCommitRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_payroll_or_admin),
    _: None = Depends(require_csrf),
) -> ImportCommitResponse:
    """Transactionally commit validated employee rows and record an audit log entry."""
    return commit_employee_import(
        db=db,
        rows=req.rows,
        user_id=user.id,
    )
