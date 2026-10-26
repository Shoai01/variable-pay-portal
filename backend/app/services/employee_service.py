from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session

from app.core.errors import ForbiddenError
from app.core.pagination import escape_like, resolve_page
from app.db.models.employee import Employee
from app.db.models.user import User
from app.schemas.employee import (
    EmployeeListResponse,
    EmployeeResponse,
    EmployeeSummaryCounters,
)


def list_employees(
    db: Session,
    user: User,
    search: str | None = None,
    is_active: bool | None = None,
    page: int = 1,
    page_size: int = 10,
) -> EmployeeListResponse:
    if user.role not in ("Manager", "Payroll"):
        raise ForbiddenError("Access denied: Employee records are limited to Payroll and Managers.")
    # Managers are strictly scoped to their own direct reports.
    scope = [Employee.manager_id == user.id] if user.role == "Manager" else []

    # Filters are built once and shared by the count and page queries.
    conditions = list(scope)
    if search and search.strip():
        term = f"%{escape_like(search.strip())}%"
        conditions.append(
            or_(
                Employee.eid.ilike(term, escape="\\"),
                Employee.employee_name.ilike(term, escape="\\"),
            )
        )
    if is_active is not None:
        conditions.append(Employee.is_active.is_(is_active))

    total = db.scalar(select(func.count(Employee.id)).where(*conditions)) or 0
    window = resolve_page(total, page, page_size)

    rows = db.execute(
        select(Employee, User.full_name.label("manager_name"))
        .outerjoin(User, Employee.manager_id == User.id)
        .where(*conditions)
        .order_by(Employee.eid.asc())
        .offset(window.offset)
        .limit(window.page_size)
    ).all()

    items = []
    for emp, manager_name in rows:
        items.append(
            EmployeeResponse(
                id=emp.id,
                eid=emp.eid,
                employee_name=emp.employee_name,
                joining_date=emp.joining_date,
                resignation_date=emp.resignation_date,
                exit_date=emp.exit_date,
                manager_id=emp.manager_id,
                manager_name=manager_name,
                raw_manager_name=emp.raw_manager_name,
                is_active=emp.is_active,
                created_at=emp.created_at,
                updated_at=emp.updated_at,
            )
        )

    # Overall counters (unaffected by search/status filters, but within the user's scope).
    total_count, active_count = db.execute(
        select(
            func.count(Employee.id),
            func.coalesce(func.sum(case((Employee.is_active.is_(True), 1), else_=0)), 0),
        ).where(*scope)
    ).one()
    inactive_count = total_count - active_count

    return EmployeeListResponse(
        items=items,
        total=total,
        page=window.page,
        page_size=window.page_size,
        total_pages=window.total_pages,
        summary=EmployeeSummaryCounters(
            total=total_count,
            active=active_count,
            inactive=inactive_count,
        ),
    )
