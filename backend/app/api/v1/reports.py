"""Reporting and Payroll Exports API Router.

Stage 6 Implementation: Secure payout disbursement reporting, safe Excel/CSV
exports with formula-injection defenses, manager grading distribution analysis,
and system audit logs.
"""

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.api.v1.auth import get_current_user
from app.core.errors import ForbiddenError
from app.db.models.user import User
from app.schemas.report import (
    AuditReportResponse,
    ManagerComplianceResponse,
    PayoutReportResponse,
)
from app.services.report_service import (
    generate_audit_csv,
    generate_payout_csv,
    generate_payout_excel,
    get_audit_trail_report,
    get_manager_compliance_report,
    get_payout_report,
)

router = APIRouter(prefix="/reports", tags=["reports"])


def require_payroll(user: User = Depends(get_current_user)) -> User:
    """Restricts financial disbursement and calculation reports strictly to Payroll."""
    if user.role != "Payroll":
        raise ForbiddenError(
            "Access denied: Variable pay disbursement reporting is strictly restricted to Payroll."
        )
    return user


def require_payroll_or_admin(user: User = Depends(get_current_user)) -> User:
    """Restricts administrative and compliance reports to Payroll and Admin roles."""
    if user.role not in ("Payroll", "Admin"):
        raise ForbiddenError(
            "Access denied: You do not have permission to view administrative reports."
        )
    return user


@router.get("/payouts", response_model=PayoutReportResponse)
def get_quarterly_payout_report(
    quarter_id: int = Query(..., gt=0, description="Target quarter ID"),
    db: Session = Depends(get_db),
    user: User = Depends(require_payroll),
) -> PayoutReportResponse:
    """Retrieve detailed employee-level payout disbursement report with summary KPIs."""
    return get_payout_report(db=db, quarter_id=quarter_id)


@router.get("/payouts/export/excel")
def export_payouts_excel(
    quarter_id: int = Query(..., gt=0, description="Target quarter ID"),
    db: Session = Depends(get_db),
    user: User = Depends(require_payroll),
) -> Response:
    """Download styled, sanitized Excel (.xlsx) file for payroll disbursement processing."""
    content, filename = generate_payout_excel(db=db, quarter_id=quarter_id)
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/payouts/export/csv")
def export_payouts_csv(
    quarter_id: int = Query(..., gt=0, description="Target quarter ID"),
    db: Session = Depends(get_db),
    user: User = Depends(require_payroll),
) -> Response:
    """Download sanitized CSV file for bank and HRMS payroll integrations."""
    content, filename = generate_payout_csv(db=db, quarter_id=quarter_id)
    return Response(
        content=content,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/managers", response_model=ManagerComplianceResponse)
def get_manager_grading_compliance(
    quarter_id: int = Query(..., gt=0, description="Target quarter ID"),
    db: Session = Depends(get_db),
    user: User = Depends(require_payroll_or_admin),
) -> ManagerComplianceResponse:
    """Retrieve manager performance grading completion progress and grade distributions."""
    return get_manager_compliance_report(db=db, quarter_id=quarter_id)


@router.get("/audit", response_model=AuditReportResponse)
def get_system_audit_trail(
    entity_type: str | None = Query(None, description="Optional entity type filter"),
    action: str | None = Query(None, description="Optional action filter substring"),
    limit: int = Query(200, ge=1, le=1000, description="Max event rows to fetch"),
    db: Session = Depends(get_db),
    user: User = Depends(require_payroll_or_admin),
) -> AuditReportResponse:
    """Retrieve chronological system audit logs for administrative review."""
    return get_audit_trail_report(
        db=db, entity_type=entity_type, action=action, limit=limit
    )


@router.get("/audit/export/csv")
def export_audit_trail_csv(
    entity_type: str | None = Query(None, description="Optional entity type filter"),
    action: str | None = Query(None, description="Optional action filter substring"),
    db: Session = Depends(get_db),
    user: User = Depends(require_payroll_or_admin),
) -> Response:
    """Download sanitized CSV log of system audit events."""
    content, filename = generate_audit_csv(
        db=db, entity_type=entity_type, action=action
    )
    return Response(
        content=content,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
