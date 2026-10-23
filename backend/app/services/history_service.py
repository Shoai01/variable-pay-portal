from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.errors import ForbiddenError
from app.core.pagination import escape_like, resolve_page
from app.db.models.employee import Employee
from app.db.models.salary_history import SalaryHistory
from app.db.models.user import User
from app.schemas.salary_history import (
    EmployeeSalaryProgression,
    SalaryHistoryListResponse,
    SalaryHistorySummary,
)

LAST_THREE_FINANCIAL_YEARS = ["FY24", "FY25", "FY26"]


def ensure_default_salary_history(db: Session) -> None:
    """Seed baseline 3-year salary progression records for demo employees if table is empty."""
    existing_count = db.scalar(select(func.count(SalaryHistory.id))) or 0
    if existing_count > 0:
        return

    employees = db.scalars(select(Employee).where(Employee.is_active.is_(True))).all()
    if not employees:
        return

    records_to_seed: list[SalaryHistory] = []
    for emp in employees:
        # Base salary between 6.5L and 15L depending on employee ID
        base_amount = Decimal("650000.00") + Decimal((emp.id % 12) * 75000)

        # FY24: Initial record
        records_to_seed.append(
            SalaryHistory(
                employee_id=emp.id,
                financial_year="FY24",
                salary_amount=base_amount,
                increment_percentage=Decimal("8.50"),
                effective_date=date(2023, 4, 1),
            )
        )

        # FY25: ~10% increment
        inc_fy25 = Decimal("10.00") + Decimal((emp.id % 4) * 0.5)
        salary_fy25 = (base_amount * (Decimal("1") + (inc_fy25 / Decimal("100")))).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        records_to_seed.append(
            SalaryHistory(
                employee_id=emp.id,
                financial_year="FY25",
                salary_amount=salary_fy25,
                increment_percentage=inc_fy25,
                effective_date=date(2024, 4, 1),
            )
        )

        # FY26: ~11-13% increment
        inc_fy26 = Decimal("11.50") + Decimal((emp.id % 5) * 0.5)
        salary_fy26 = (salary_fy25 * (Decimal("1") + (inc_fy26 / Decimal("100")))).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        records_to_seed.append(
            SalaryHistory(
                employee_id=emp.id,
                financial_year="FY26",
                salary_amount=salary_fy26,
                increment_percentage=inc_fy26,
                effective_date=date(2025, 4, 1),
            )
        )

    db.add_all(records_to_seed)
    db.commit()


def get_salary_history_progression(
    db: Session,
    user: User,
    search: str | None = None,
    financial_year: str | None = None,
    page: int = 1,
    page_size: int = 20,
) -> SalaryHistoryListResponse:
    # Strict role boundary: only Payroll and Admin can view compensation details
    if user.role not in ("Admin", "Payroll"):
        raise ForbiddenError(
            "Access denied: Salary history is restricted to Payroll and Administrator roles."
        )

    ensure_default_salary_history(db)

    # 1. Base Query on Employees
    emp_query = (
        select(Employee, User.full_name.label("mgr_name"))
        .outerjoin(User, Employee.manager_id == User.id)
        .where(Employee.is_active.is_(True))
    )

    if search and search.strip():
        term = f"%{escape_like(search.strip().lower())}%"
        emp_query = emp_query.where(
            or_(
                func.lower(Employee.eid).like(term, escape="\\"),
                func.lower(Employee.employee_name).like(term, escape="\\"),
            )
        )

    # Count total
    total_query = select(func.count()).select_from(emp_query.subquery())
    total = db.scalar(total_query) or 0
    window = resolve_page(total, page, page_size)

    # Paginate employees
    rows = db.execute(
        emp_query.order_by(Employee.eid.asc()).offset(window.offset).limit(window.page_size)
    ).all()

    employees = [r[0] for r in rows]
    manager_names = {r[0].id: r[1] for r in rows}
    emp_ids = [e.id for e in employees]

    # 2. Retrieve Salary Records for Target Employees across the 3 FYs
    history_records: list[SalaryHistory] = []
    if emp_ids:
        history_records = db.scalars(
            select(SalaryHistory).where(
                SalaryHistory.employee_id.in_(emp_ids),
                SalaryHistory.financial_year.in_(LAST_THREE_FINANCIAL_YEARS),
            )
        ).all()

    # Map employee_id -> { "FY24": rec, "FY25": rec, "FY26": rec }
    history_by_emp: dict[int, dict[str, SalaryHistory]] = {}
    for rec in history_records:
        if rec.employee_id not in history_by_emp:
            history_by_emp[rec.employee_id] = {}
        history_by_emp[rec.employee_id][rec.financial_year] = rec

    # 3. Build Employee Progression Items
    items: list[EmployeeSalaryProgression] = []
    for emp in employees:
        emp_years = history_by_emp.get(emp.id, {})
        rec_fy24 = emp_years.get("FY24")
        rec_fy25 = emp_years.get("FY25")
        rec_fy26 = emp_years.get("FY26")

        fy24_sal = rec_fy24.salary_amount if rec_fy24 else None
        fy24_inc = rec_fy24.increment_percentage if rec_fy24 else None

        fy25_sal = rec_fy25.salary_amount if rec_fy25 else None
        fy25_inc = rec_fy25.increment_percentage if rec_fy25 else None

        fy26_sal = rec_fy26.salary_amount if rec_fy26 else None
        fy26_inc = rec_fy26.increment_percentage if rec_fy26 else None

        latest_sal = fy26_sal or fy25_sal or fy24_sal

        # Calculate cumulative 3-year growth percentage
        cum_growth: Decimal | None = None
        if fy24_sal and latest_sal and fy24_sal > Decimal("0"):
            cum_growth = (((latest_sal - fy24_sal) / fy24_sal) * Decimal("100")).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )

        items.append(
            EmployeeSalaryProgression(
                employee_id=emp.id,
                eid=emp.eid,
                employee_name=emp.employee_name,
                joining_date=emp.joining_date,
                manager_name=manager_names.get(emp.id),
                fy24_salary=fy24_sal,
                fy24_increment=fy24_inc,
                fy25_salary=fy25_sal,
                fy25_increment=fy25_inc,
                fy26_salary=fy26_sal,
                fy26_increment=fy26_inc,
                latest_salary=latest_sal,
                cumulative_growth_percentage=cum_growth,
            )
        )

    # 4. Compute Summary KPIs
    total_recorded = db.scalar(select(func.count(func.distinct(SalaryHistory.employee_id)))) or 0

    avg_inc_fy26 = db.scalar(
        select(func.avg(SalaryHistory.increment_percentage)).where(
            SalaryHistory.financial_year == "FY26"
        )
    )
    avg_increment = Decimal(str(round(avg_inc_fy26, 2))) if avg_inc_fy26 is not None else None

    # Total payroll base for FY26
    total_payroll = db.scalar(
        select(func.sum(SalaryHistory.salary_amount)).where(SalaryHistory.financial_year == "FY26")
    ) or Decimal("0.00")

    summary = SalaryHistorySummary(
        total_employees_recorded=total_recorded,
        average_increment_percentage=avg_increment,
        latest_financial_year="FY26",
        total_payroll_base=Decimal(str(total_payroll)),
    )

    return SalaryHistoryListResponse(
        items=items,
        total=total,
        page=window.page,
        page_size=window.page_size,
        total_pages=window.total_pages,
        summary=summary,
        available_financial_years=LAST_THREE_FINANCIAL_YEARS,
    )
