"""Variable Pay Calculation Engine Service.

Stage 5 Implementation: Implements pure, unit-testable financial calculations
using Python Decimal/Numeric types (zero float for money) and immutable audit snapshots.
"""

from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.errors import BadRequestError, NotFoundError
from app.db.models.audit_log import AuditLog
from app.db.models.calculation import PayoutCalculation
from app.db.models.company_performance import CompanyPerformance
from app.db.models.employee import Employee
from app.db.models.grade import QuarterlyGrade
from app.db.models.policy import PolicyVersion
from app.db.models.quarter import Quarter
from app.db.models.salary_history import SalaryHistory
from app.db.models.user import User
from app.schemas.calculation import (
    CalculationItem,
    CalculationPreviewResponse,
    CalculationRunResponse,
    CalculationSummary,
    PayoutCalculationListResponse,
    PayoutCalculationRecord,
)
from app.services.policy_service import ensure_default_policy, get_active_policy

FACTOR_PLACES = Decimal("0.0001")
MONEY_PLACES = Decimal("0.01")
PERCENT_100 = Decimal("100.00")
FOUR_QUARTERS = Decimal("4.00")


def _calculate_proration(
    employee: Employee,
    quarter: Quarter,
    policy: PolicyVersion,
) -> tuple[Decimal, int, int, str | None]:
    """Calculate the proration factor, active days, and exclusion reason for an employee."""
    total_quarter_days = (quarter.end_date - quarter.start_date).days + 1
    if total_quarter_days <= 0:
        total_quarter_days = 90  # Fallback safety

    # Check resigned employee policy rule
    if not policy.resigned_employee_eligible:
        if employee.exit_date and employee.exit_date <= quarter.end_date:
            return (
                Decimal("0.0000"),
                0,
                total_quarter_days,
                "Resigned/exited employee excluded under active policy rules.",
            )
        if employee.resignation_date and employee.resignation_date <= quarter.end_date:
            return (
                Decimal("0.0000"),
                0,
                total_quarter_days,
                "Resigned employee on notice excluded under active policy rules.",
            )

    # Date overlap calculation
    effective_start = max(quarter.start_date, employee.joining_date)
    effective_end = min(quarter.end_date, employee.exit_date) if employee.exit_date else quarter.end_date

    if effective_start > effective_end:
        return (
            Decimal("0.0000"),
            0,
            total_quarter_days,
            "Employee not active during this quarter period.",
        )

    active_days = (effective_end - effective_start).days + 1

    if policy.proration_method == "none":
        return Decimal("1.0000"), total_quarter_days, total_quarter_days, None

    if policy.proration_method == "working_days":
        # Calculate working days (Mon-Fri)
        working_days_total = sum(
            1 for d in (quarter.start_date + date.resolution * i for i in range(total_quarter_days))
            if d.weekday() < 5
        )
        working_days_active = sum(
            1 for d in (effective_start + date.resolution * i for i in range(active_days))
            if d.weekday() < 5
        )
        if working_days_total <= 0:
            return Decimal("1.0000"), active_days, total_quarter_days, None
        ratio = (Decimal(working_days_active) / Decimal(working_days_total)).quantize(
            FACTOR_PLACES, rounding=ROUND_HALF_UP
        )
        ratio = min(Decimal("1.0000"), max(Decimal("0.0000"), ratio))
        return ratio, working_days_active, working_days_total, None

    # Default: calendar_days
    ratio = (Decimal(active_days) / Decimal(total_quarter_days)).quantize(
        FACTOR_PLACES, rounding=ROUND_HALF_UP
    )
    ratio = min(Decimal("1.0000"), max(Decimal("0.0000"), ratio))
    return ratio, active_days, total_quarter_days, None


def _get_employee_salary(
    db: Session,
    employee_id: int,
    financial_year: str,
    quarter_end_date: date,
) -> tuple[Decimal, list[str]]:
    """Retrieve base salary for employee, looking first at current financial year,
    then latest effective record before quarter end date."""
    warnings: list[str] = []

    # 1. Direct financial year match
    rec = (
        db.query(SalaryHistory)
        .filter(
            SalaryHistory.employee_id == employee_id,
            SalaryHistory.financial_year == financial_year,
            SalaryHistory.effective_date <= quarter_end_date,
        )
        .order_by(SalaryHistory.effective_date.desc())
        .first()
    )

    if rec:
        return rec.salary_amount, warnings

    # 2. Latest prior effective salary
    rec = (
        db.query(SalaryHistory)
        .filter(
            SalaryHistory.employee_id == employee_id,
            SalaryHistory.effective_date <= quarter_end_date,
        )
        .order_by(SalaryHistory.effective_date.desc())
        .first()
    )

    if rec:
        warnings.append(
            f"Using {rec.financial_year} salary (effective {rec.effective_date}) as {financial_year} record was not found."
        )
        return rec.salary_amount, warnings

    warnings.append("No salary record on file. Payout basis defaulted to 0.00.")
    return Decimal("0.00"), warnings


def _build_calculation_item(
    employee: Employee,
    quarter: Quarter,
    policy: PolicyVersion,
    company_perf: CompanyPerformance | None,
    grade_record: QuarterlyGrade | None,
    annual_salary: Decimal,
    salary_warnings: list[str],
) -> tuple[CalculationItem, dict[str, Any]]:
    """Compute individual calculation metrics and input snapshot."""
    warnings = list(salary_warnings)
    quarter_label = f"{quarter.financial_year} {quarter.quarter}"

    # Target variable amount
    target_var_pct = policy.target_variable_percentage
    quarterly_eligible = (
        annual_salary * (target_var_pct / PERCENT_100) / FOUR_QUARTERS
    ).quantize(MONEY_PLACES, rounding=ROUND_HALF_UP)

    # Proration
    proration_factor, active_days, total_days, exclusion_reason = _calculate_proration(
        employee, quarter, policy
    )

    # Grade & Multiplier
    grade_lookup = {gr.grade: gr.payout_percentage for gr in policy.grade_rules if gr.is_active}
    grade_factor: Decimal | None = None
    grade_val: str | None = None
    status = "Calculated"
    reason = exclusion_reason

    if exclusion_reason:
        status = "Excluded"

    if grade_record and grade_record.status == "Submitted":
        grade_val = grade_record.grade
        if grade_val == "Not Payable":
            grade_factor = Decimal("0.0000")
            status = "Excluded"
            reason = f"Not Payable: {grade_record.not_payable_reason or 'No reason provided'}"
        elif grade_val in grade_lookup:
            grade_factor = (grade_lookup[grade_val] / PERCENT_100).quantize(
                FACTOR_PLACES, rounding=ROUND_HALF_UP
            )
        else:
            grade_factor = Decimal("0.0000")
            warnings.append(f"Grade '{grade_val}' is not configured in policy {policy.version}.")
    else:
        status = "Pending"
        reason = "Grade pending manager submission"
        warnings.append("Grade pending manager submission.")

    # Company performance factor
    company_factor: Decimal | None = None
    if company_perf:
        company_factor = (company_perf.performance_percentage / PERCENT_100).quantize(
            FACTOR_PLACES, rounding=ROUND_HALF_UP
        )
    else:
        warnings.append("Company performance percentage has not been entered for this quarter.")

    # Combined performance factor
    ind_weight = (policy.individual_weight_percentage / PERCENT_100).quantize(FACTOR_PLACES)
    comp_weight = (policy.company_weight_percentage / PERCENT_100).quantize(FACTOR_PLACES)

    performance_factor: Decimal | None = None
    if status == "Excluded":
        performance_factor = Decimal("0.0000")
    elif grade_factor is not None:
        effective_company_factor = company_factor if company_factor is not None else Decimal("0.0000")
        performance_factor = (
            (grade_factor * ind_weight) + (effective_company_factor * comp_weight)
        ).quantize(FACTOR_PLACES, rounding=ROUND_HALF_UP)

    # Final calculated amount
    if status in ("Excluded", "Pending") or performance_factor is None or quarterly_eligible == Decimal("0.00"):
        calculated_amount = Decimal("0.00")
    else:
        calculated_amount = (
            quarterly_eligible * performance_factor * proration_factor
        ).quantize(MONEY_PLACES, rounding=ROUND_HALF_UP)

    snapshot: dict[str, Any] = {
        "employee_eid": employee.eid,
        "employee_name": employee.employee_name,
        "policy_version": policy.version,
        "policy_version_id": policy.id,
        "financial_year": quarter.financial_year,
        "quarter": quarter.quarter,
        "annual_base_salary": str(annual_salary),
        "target_variable_percentage": str(policy.target_variable_percentage),
        "quarterly_eligible_amount": str(quarterly_eligible),
        "grade": grade_val,
        "grade_factor": str(grade_factor) if grade_factor is not None else None,
        "individual_weight_percentage": str(policy.individual_weight_percentage),
        "company_performance_percentage": str(company_perf.performance_percentage) if company_perf else None,
        "company_factor": str(company_factor) if company_factor is not None else None,
        "company_weight_percentage": str(policy.company_weight_percentage),
        "performance_factor": str(performance_factor) if performance_factor is not None else None,
        "proration_method": policy.proration_method,
        "active_days": active_days,
        "total_quarter_days": total_days,
        "proration_factor": str(proration_factor),
        "calculated_amount": str(calculated_amount),
        "status": status,
        "reason": reason,
    }

    item = CalculationItem(
        employee_id=employee.id,
        eid=employee.eid,
        employee_name=employee.employee_name,
        quarter_id=quarter.id,
        quarter_label=quarter_label,
        policy_version_id=policy.id,
        policy_version=policy.version,
        base_salary=annual_salary,
        eligible_amount=quarterly_eligible,
        grade=grade_val,
        grade_factor=grade_factor,
        company_factor=company_factor,
        performance_factor=performance_factor,
        proration_factor=proration_factor,
        active_days=active_days,
        total_quarter_days=total_days,
        calculated_amount=calculated_amount,
        status=status,
        reason=reason,
        warnings=warnings,
    )

    return item, snapshot


def compute_calculation_preview(
    db: Session,
    quarter_id: int,
) -> CalculationPreviewResponse:
    """Preview calculations for a quarter without writing to the database."""
    quarter = db.get(Quarter, quarter_id)
    if not quarter:
        raise NotFoundError(f"Quarter with ID {quarter_id} not found.")

    if quarter.end_date >= date.today():
        raise BadRequestError(
            f"Cannot calculate payouts for {quarter.financial_year} {quarter.quarter} because the quarter has not ended yet. "
            f"The period ends on {quarter.end_date}."
        )

    policy = get_active_policy(db)
    if not policy:
        # Default policy seeding if none active
        first_user = db.query(User).filter(User.role == "Payroll").first()
        policy = ensure_default_policy(db, creator_id=first_user.id if first_user else 1)

    # Get Company Performance
    company_perf = (
        db.query(CompanyPerformance)
        .filter(CompanyPerformance.quarter_id == quarter.id)
        .order_by(CompanyPerformance.effective_date.desc())
        .first()
    )

    # Fetch active employees
    employees = (
        db.query(Employee)
        .filter(Employee.is_active.is_(True))
        .order_by(Employee.eid)
        .all()
    )

    # Fetch all submitted grades for this quarter in batch
    grades_query = (
        db.query(QuarterlyGrade)
        .filter(QuarterlyGrade.quarter_id == quarter.id)
        .all()
    )
    grades_map = {g.employee_id: g for g in grades_query}

    items: list[CalculationItem] = []
    total_payout = Decimal("0.00")
    calculated_cnt = 0
    excluded_cnt = 0
    pending_cnt = 0

    for emp in employees:
        annual_salary, sal_warnings = _get_employee_salary(
            db, emp.id, quarter.financial_year, quarter.end_date
        )
        grade_record = grades_map.get(emp.id)

        item, _ = _build_calculation_item(
            employee=emp,
            quarter=quarter,
            policy=policy,
            company_perf=company_perf,
            grade_record=grade_record,
            annual_salary=annual_salary,
            salary_warnings=sal_warnings,
        )

        items.append(item)
        if item.status == "Calculated":
            calculated_cnt += 1
            total_payout += item.calculated_amount
        elif item.status == "Excluded":
            excluded_cnt += 1
        elif item.status == "Pending":
            pending_cnt += 1

    avg_payout = (
        (total_payout / Decimal(calculated_cnt)).quantize(MONEY_PLACES, rounding=ROUND_HALF_UP)
        if calculated_cnt > 0
        else Decimal("0.00")
    )

    summary = CalculationSummary(
        quarter_id=quarter.id,
        quarter_label=f"{quarter.financial_year} {quarter.quarter}",
        policy_version=policy.version,
        individual_weight_percentage=policy.individual_weight_percentage,
        company_weight_percentage=policy.company_weight_percentage,
        target_variable_percentage=policy.target_variable_percentage,
        proration_method=policy.proration_method,
        company_performance_percentage=company_perf.performance_percentage if company_perf else None,
        has_company_performance=company_perf is not None,
        total_employees=len(employees),
        calculated_count=calculated_cnt,
        excluded_count=excluded_cnt,
        pending_count=pending_cnt,
        total_payout_amount=total_payout,
        average_payout_amount=avg_payout,
    )

    return CalculationPreviewResponse(summary=summary, items=items)


def execute_calculation_run(
    db: Session,
    user: User,
    quarter_id: int,
    notes: str | None = None,
) -> CalculationRunResponse:
    """Transactionally commit payout calculation results to the database."""
    preview = compute_calculation_preview(db, quarter_id)
    quarter = db.get(Quarter, quarter_id)
    if not quarter:
        raise NotFoundError("Quarter not found.")

    policy = get_active_policy(db)
    if not policy:
        raise BadRequestError("No active policy found to execute calculations.")

    company_perf = (
        db.query(CompanyPerformance)
        .filter(CompanyPerformance.quarter_id == quarter.id)
        .order_by(CompanyPerformance.effective_date.desc())
        .first()
    )

    # Clean replace existing unfinalized calculations for this quarter
    existing_calculations = (
        db.query(PayoutCalculation)
        .filter(PayoutCalculation.quarter_id == quarter.id)
        .all()
    )
    for calc in existing_calculations:
        if calc.status == "Finalized":
            raise BadRequestError(
                f"Calculations for {quarter.financial_year} {quarter.quarter} have already been Finalized and cannot be overwritten."
            )
        db.delete(calc)
    db.flush()

    records_committed = 0
    total_payout = Decimal("0.00")

    for item in preview.items:
        # Fetch snapshot
        emp = db.get(Employee, item.employee_id)
        if not emp:
            continue

        grade_rec = (
            db.query(QuarterlyGrade)
            .filter(QuarterlyGrade.employee_id == emp.id, QuarterlyGrade.quarter_id == quarter.id)
            .first()
        )

        _, snapshot = _build_calculation_item(
            employee=emp,
            quarter=quarter,
            policy=policy,
            company_perf=company_perf,
            grade_record=grade_rec,
            annual_salary=item.base_salary,
            salary_warnings=[],
        )

        db_calc = PayoutCalculation(
            employee_id=emp.id,
            quarter_id=quarter.id,
            policy_version_id=policy.id,
            company_performance_id=company_perf.id if company_perf else None,
            eligible_amount=item.eligible_amount,
            grade_factor=item.grade_factor,
            company_factor=item.company_factor,
            performance_factor=item.performance_factor,
            proration_factor=item.proration_factor,
            calculated_amount=item.calculated_amount,
            status="Excluded" if item.status == "Excluded" else "Calculated",
            input_snapshot=snapshot,
            calculated_by=user.id,
        )
        db.add(db_calc)
        records_committed += 1
        if item.status == "Calculated":
            total_payout += item.calculated_amount

    # Log audit event
    db.add(
        AuditLog(
            user_id=user.id,
            action="calculation_run_executed",
            entity_type="payout_calculations",
            entity_id=quarter.id,
            details={
                "quarter": f"{quarter.financial_year} {quarter.quarter}",
                "policy_version": policy.version,
                "records_committed": records_committed,
                "total_payout_amount": str(total_payout),
                "calculated_count": preview.summary.calculated_count,
                "excluded_count": preview.summary.excluded_count,
                "notes": notes,
            },
        )
    )

    db.commit()

    return CalculationRunResponse(
        message=f"Calculated and saved payouts for {records_committed} employees in {quarter.financial_year} {quarter.quarter}.",
        quarter_id=quarter.id,
        records_committed=records_committed,
        total_payout_amount=total_payout,
        summary=preview.summary,
    )


def get_calculations_for_quarter(
    db: Session,
    quarter_id: int,
) -> PayoutCalculationListResponse:
    """Retrieve saved payout calculations for a quarter."""
    quarter = db.get(Quarter, quarter_id)
    if not quarter:
        raise NotFoundError("Quarter not found.")

    calcs = (
        db.query(PayoutCalculation)
        .options(
            joinedload(PayoutCalculation.employee),
            joinedload(PayoutCalculation.policy_version),
            joinedload(PayoutCalculation.calculator),
        )
        .filter(PayoutCalculation.quarter_id == quarter.id)
        .order_by(PayoutCalculation.id)
        .all()
    )

    records: list[PayoutCalculationRecord] = []
    total_payout = Decimal("0.00")
    calculated_cnt = 0
    excluded_cnt = 0

    for c in calcs:
        emp_name = c.employee.employee_name if c.employee else "Unknown"
        emp_eid = c.employee.eid if c.employee else "N/A"
        pol_version = c.policy_version.version if c.policy_version else "Unknown"
        calc_name = c.calculator.username if c.calculator else "System"

        records.append(
            PayoutCalculationRecord(
                id=c.id,
                employee_id=c.employee_id,
                eid=emp_eid,
                employee_name=emp_name,
                quarter_id=c.quarter_id,
                quarter_label=f"{quarter.financial_year} {quarter.quarter}",
                policy_version_id=c.policy_version_id,
                policy_version=pol_version,
                eligible_amount=c.eligible_amount,
                grade_factor=c.grade_factor,
                company_factor=c.company_factor,
                performance_factor=c.performance_factor,
                proration_factor=c.proration_factor,
                calculated_amount=c.calculated_amount,
                status=c.status,
                input_snapshot=c.input_snapshot,
                calculated_by=c.calculated_by,
                calculated_by_name=calc_name,
                created_at=c.created_at,
            )
        )
        if c.status == "Calculated":
            calculated_cnt += 1
            total_payout += c.calculated_amount
        else:
            excluded_cnt += 1

    summary: CalculationSummary | None = None
    if calcs:
        first_policy = calcs[0].policy_version
        avg_payout = (
            (total_payout / Decimal(calculated_cnt)).quantize(MONEY_PLACES, rounding=ROUND_HALF_UP)
            if calculated_cnt > 0
            else Decimal("0.00")
        )
        summary = CalculationSummary(
            quarter_id=quarter.id,
            quarter_label=f"{quarter.financial_year} {quarter.quarter}",
            policy_version=first_policy.version if first_policy else "N/A",
            individual_weight_percentage=first_policy.individual_weight_percentage if first_policy else Decimal("80.00"),
            company_weight_percentage=first_policy.company_weight_percentage if first_policy else Decimal("20.00"),
            target_variable_percentage=first_policy.target_variable_percentage if first_policy else Decimal("10.00"),
            proration_method=first_policy.proration_method if first_policy else "calendar_days",
            company_performance_percentage=None,
            has_company_performance=True,
            total_employees=len(calcs),
            calculated_count=calculated_cnt,
            excluded_count=excluded_cnt,
            pending_count=0,
            total_payout_amount=total_payout,
            average_payout_amount=avg_payout,
        )

    return PayoutCalculationListResponse(summary=summary, records=records)
