from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import BadRequestError, ConflictError, ForbiddenError, NotFoundError
from app.db.models.audit_log import AuditLog
from app.db.models.calculation import PayoutCalculation
from app.db.models.company_performance import CompanyPerformance
from app.db.models.quarter import Quarter
from app.db.models.user import User
from app.schemas.company_performance import (
    CompanyPerformanceCreate,
    CompanyPerformanceListResponse,
    CompanyPerformanceResponse,
    CompanyPerformanceSummary,
    CompanyPerformanceUpdate,
)
from app.services.quarter_service import (
    business_today,
    ensure_default_quarters,
    is_current_quarter,
)


def ensure_default_company_performance(db: Session) -> None:
    """Seed baseline company performance records for FY27 if table is empty."""
    ensure_default_quarters(db)
    count = db.scalar(select(func.count(CompanyPerformance.id))) or 0
    if count > 0:
        return

    q1 = db.scalar(select(Quarter).where(Quarter.financial_year == "FY27", Quarter.quarter == "Q1"))
    q2 = db.scalar(select(Quarter).where(Quarter.financial_year == "FY27", Quarter.quarter == "Q2"))

    records: list[CompanyPerformance] = []
    if q1:
        records.append(
            CompanyPerformance(
                quarter_id=q1.id,
                performance_percentage=Decimal("98.50"),
                effective_date=date(2026, 6, 30),
                remarks="Q1 corporate target achievement (financial and operational KPIs)",
            )
        )
    if q2:
        records.append(
            CompanyPerformance(
                quarter_id=q2.id,
                performance_percentage=Decimal("104.20"),
                effective_date=date(2026, 9, 30),
                remarks="Q2 target exceeded; quarterly revenue growth above plan",
            )
        )

    if records:
        db.add_all(records)
        db.commit()


def check_payroll_role(user: User) -> None:
    """Enforce strict role boundary: only Payroll can manage company performance."""
    if user.role != "Payroll":
        raise ForbiddenError("Access denied: Restricted to the Payroll role.")


def _to_performance_response(
    cp: CompanyPerformance, quarter: Quarter
) -> CompanyPerformanceResponse:
    return CompanyPerformanceResponse(
        id=cp.id,
        quarter_id=cp.quarter_id,
        financial_year=quarter.financial_year,
        quarter=quarter.quarter,
        quarter_start_date=quarter.start_date,
        quarter_end_date=quarter.end_date,
        is_current_quarter=is_current_quarter(quarter, business_today()),
        performance_percentage=cp.performance_percentage,
        effective_date=cp.effective_date,
        remarks=cp.remarks,
        created_at=cp.created_at,
        updated_at=cp.updated_at,
    )


def list_company_performance(
    db: Session,
    user: User,
    financial_year: str | None = None,
) -> CompanyPerformanceListResponse:
    check_payroll_role(user)
    ensure_default_company_performance(db)

    query = (
        select(CompanyPerformance, Quarter)
        .join(Quarter, CompanyPerformance.quarter_id == Quarter.id)
        .order_by(Quarter.start_date.desc(), CompanyPerformance.effective_date.desc())
    )

    if financial_year:
        query = query.where(Quarter.financial_year == financial_year)

    rows = db.execute(query).all()
    items: list[CompanyPerformanceResponse] = []
    total_pct = Decimal("0.00")
    today = business_today()
    current_perf: Decimal | None = None
    latest_perf: Decimal | None = None

    for idx, (cp, q) in enumerate(rows):
        resp_item = _to_performance_response(cp, q)
        items.append(resp_item)
        total_pct += cp.performance_percentage
        if idx == 0:
            latest_perf = cp.performance_percentage
        if is_current_quarter(q, today):
            current_perf = cp.performance_percentage

    avg_perf: Decimal | None = None
    if items:
        avg_perf = (total_pct / Decimal(len(items))).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )

    summary = CompanyPerformanceSummary(
        total_entries=len(items),
        average_performance=avg_perf,
        latest_performance=latest_perf,
        current_quarter_performance=current_perf,
    )

    return CompanyPerformanceListResponse(items=items, summary=summary)


def create_company_performance(
    db: Session,
    user: User,
    data: CompanyPerformanceCreate,
) -> CompanyPerformanceResponse:
    check_payroll_role(user)

    quarter = db.scalar(select(Quarter).where(Quarter.id == data.quarter_id))
    if not quarter:
        raise NotFoundError(f"Quarter with ID {data.quarter_id} not found.")

    # Enforce uniqueness of (quarter_id, effective_date)
    existing = db.scalar(
        select(CompanyPerformance).where(
            CompanyPerformance.quarter_id == data.quarter_id,
            CompanyPerformance.effective_date == data.effective_date,
        )
    )
    if existing:
        raise ConflictError(
            f"A company performance record for {quarter.financial_year} "
            f"{quarter.quarter} on {data.effective_date} already exists."
        )

    record = CompanyPerformance(
        quarter_id=data.quarter_id,
        performance_percentage=data.performance_percentage,
        effective_date=data.effective_date,
        remarks=data.remarks,
    )
    db.add(record)
    db.flush()

    # System audit logging
    audit = AuditLog(
        user_id=user.id,
        action="company_performance_created",
        entity_type="CompanyPerformance",
        entity_id=record.id,
        details={
            "financial_year": quarter.financial_year,
            "quarter": quarter.quarter,
            "performance_percentage": str(record.performance_percentage),
            "effective_date": str(record.effective_date),
            "remarks": record.remarks,
        },
    )
    db.add(audit)
    db.commit()
    db.refresh(record)

    return _to_performance_response(record, quarter)


def update_company_performance(
    db: Session,
    user: User,
    record_id: int,
    data: CompanyPerformanceUpdate,
) -> CompanyPerformanceResponse:
    check_payroll_role(user)

    record = db.scalar(select(CompanyPerformance).where(CompanyPerformance.id == record_id))
    if not record:
        raise NotFoundError(f"Company performance record with ID {record_id} not found.")

    quarter = db.scalar(select(Quarter).where(Quarter.id == record.quarter_id))
    if not quarter:
        raise NotFoundError(f"Quarter with ID {record.quarter_id} not found.")

    # Check uniqueness if effective date changed
    if data.effective_date is not None and data.effective_date != record.effective_date:
        existing = db.scalar(
            select(CompanyPerformance).where(
                CompanyPerformance.quarter_id == record.quarter_id,
                CompanyPerformance.effective_date == data.effective_date,
                CompanyPerformance.id != record.id,
            )
        )
        if existing:
            raise ConflictError(
                f"A company performance record for {quarter.financial_year} "
                f"{quarter.quarter} on {data.effective_date} already exists."
            )
        record.effective_date = data.effective_date

    old_percentage = record.performance_percentage
    if data.performance_percentage is not None:
        record.performance_percentage = data.performance_percentage

    if data.remarks is not None:
        record.remarks = data.remarks

    # System audit logging
    audit = AuditLog(
        user_id=user.id,
        action="company_performance_updated",
        entity_type="CompanyPerformance",
        entity_id=record.id,
        details={
            "financial_year": quarter.financial_year,
            "quarter": quarter.quarter,
            "old_percentage": str(old_percentage),
            "new_percentage": str(record.performance_percentage),
            "effective_date": str(record.effective_date),
            "remarks": record.remarks,
        },
    )
    db.add(audit)
    db.commit()
    db.refresh(record)

    return _to_performance_response(record, quarter)


def delete_company_performance(
    db: Session,
    user: User,
    record_id: int,
) -> None:
    check_payroll_role(user)

    record = db.scalar(select(CompanyPerformance).where(CompanyPerformance.id == record_id))
    if not record:
        raise NotFoundError(f"Company performance record with ID {record_id} not found.")

    # Check if referenced in payout calculations
    calc_count = (
        db.scalar(
            select(func.count(PayoutCalculation.id)).where(
                PayoutCalculation.company_performance_id == record_id
            )
        )
        or 0
    )
    if calc_count > 0:
        raise BadRequestError(
            "Cannot delete company performance record linked to existing payout calculations."
        )

    quarter = db.scalar(select(Quarter).where(Quarter.id == record.quarter_id))

    audit = AuditLog(
        user_id=user.id,
        action="company_performance_deleted",
        entity_type="CompanyPerformance",
        entity_id=record.id,
        details={
            "quarter_id": record.quarter_id,
            "financial_year": quarter.financial_year if quarter else "Unknown",
            "quarter": quarter.quarter if quarter else "Unknown",
            "performance_percentage": str(record.performance_percentage),
            "effective_date": str(record.effective_date),
        },
    )
    db.add(audit)
    db.delete(record)
    db.commit()
