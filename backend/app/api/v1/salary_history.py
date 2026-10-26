from fastapi import APIRouter, Depends, File, Query, Response, UploadFile
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.api.v1.auth import get_current_user, require_csrf
from app.core.errors import BadRequestError, ForbiddenError
from app.db.models.user import User
from app.schemas.salary_history import (
    SalaryHistoryListResponse,
    SalaryImportCommitRequest,
    SalaryImportCommitResponse,
    SalaryImportPreviewResponse,
)
from app.services.history_service import get_salary_history_progression
from app.services.salary_import_service import (
    commit_salary_import,
    generate_salary_template_bytes,
    parse_and_validate_salary_import,
)

router = APIRouter(prefix="/salary-history", tags=["salary-history"])


def require_payroll(user: User = Depends(get_current_user)) -> User:
    if user.role != "Payroll":
        raise ForbiddenError("Access denied: Salary history is restricted to the Payroll role.")
    return user


@router.get("", response_model=SalaryHistoryListResponse)
def get_salary_history(
    search: str | None = Query(default=None, max_length=100),
    financial_year: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
    user: User = Depends(require_payroll),
) -> SalaryHistoryListResponse:
    """Retrieve employee salary progression for the last 3 financial years."""
    return get_salary_history_progression(
        db=db,
        user=user,
        search=search,
        financial_year=financial_year,
        page=page,
        page_size=page_size,
    )


@router.get("/template")
def download_salary_template(
    user: User = Depends(require_payroll),
) -> Response:
    """Download standardized Excel template for bulk salary history import."""
    excel_bytes = generate_salary_template_bytes()
    return Response(
        content=excel_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": 'attachment; filename="salary_history_template.xlsx"',
        },
    )


@router.post("/import/preview", response_model=SalaryImportPreviewResponse)
async def preview_salary_import(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(require_payroll),
) -> SalaryImportPreviewResponse:
    """Upload an Excel (.xlsx, .xlsm) or CSV file and return a row validation preview."""
    if not file.filename:
        raise BadRequestError("Filename is missing.")

    file_bytes = await file.read()
    return parse_and_validate_salary_import(
        file_bytes=file_bytes,
        filename=file.filename,
        db=db,
    )


@router.post("/import/commit", response_model=SalaryImportCommitResponse)
def commit_salary_import_endpoint(
    req: SalaryImportCommitRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_payroll),
    _: None = Depends(require_csrf),
) -> SalaryImportCommitResponse:
    """Transactionally commit validated salary history records."""
    return commit_salary_import(
        db=db,
        rows=req.rows,
        user_id=user.id,
    )
