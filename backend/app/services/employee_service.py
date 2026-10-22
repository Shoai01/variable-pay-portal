import math

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models.employee import Employee
from app.db.models.user import User
from app.schemas.employee import (
    EmployeeListResponse,
    EmployeeResponse,
    EmployeeSummaryCounters,
)


def list_employees(
    db: Session,
    search: str | None = None,
    is_active: bool | None = None,
    page: int = 1,
    page_size: int = 20,
) -> EmployeeListResponse:
    page = max(1, page)
    page_size = max(1, min(page_size, 100))

    # Base query joined with manager user
    query = select(
        Employee,
        User.full_name.label("manager_name"),
    ).outerjoin(User, Employee.manager_id == User.id)

    if search:
        search_term = f"%{search.strip()}%"
        query = query.where(
            (Employee.eid.ilike(search_term)) | (Employee.employee_name.ilike(search_term))
        )

    if is_active is not None:
        query = query.where(Employee.is_active.is_(is_active))

    # Total matching records
    count_query = select(func.count(Employee.id))
    if search:
        search_term = f"%{search.strip()}%"
        count_query = count_query.where(
            (Employee.eid.ilike(search_term)) | (Employee.employee_name.ilike(search_term))
        )
    if is_active is not None:
        count_query = count_query.where(Employee.is_active.is_(is_active))

    total = db.scalar(count_query) or 0
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1

    # Execute pagination
    offset = (page - 1) * page_size
    query = query.order_by(Employee.eid.asc()).offset(offset).limit(page_size)
    rows = db.execute(query).all()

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
                is_active=emp.is_active,
                created_at=emp.created_at,
                updated_at=emp.updated_at,
            )
        )

    # Compute overall summary counters
    total_count = db.scalar(select(func.count(Employee.id))) or 0
    active_count = (
        db.scalar(select(func.count(Employee.id)).where(Employee.is_active.is_(True))) or 0
    )
    inactive_count = total_count - active_count

    return EmployeeListResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        summary=EmployeeSummaryCounters(
            total=total_count,
            active=active_count,
            inactive=inactive_count,
        ),
    )
