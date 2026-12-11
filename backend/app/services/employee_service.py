from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session

from app.core.errors import ConflictError, ForbiddenError, NotFoundError
from app.core.pagination import escape_like, resolve_page
from app.db.models.audit_log import AuditLog
from app.db.models.employee import Employee
from app.db.models.user import User
from app.schemas.employee import (
    EmployeeCreate,
    EmployeeListResponse,
    EmployeeResponse,
    EmployeeSummaryCounters,
    ManagerOption,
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


def list_active_managers(db: Session) -> list[ManagerOption]:
    """Retrieve list of active users with role 'Manager' for employee alignment."""
    stmt = (
        select(User.id, User.full_name, User.username, User.email)
        .where(User.role == "Manager", User.is_active.is_(True))
        .order_by(User.full_name.asc(), User.username.asc())
    )
    results = db.execute(stmt).all()
    return [
        ManagerOption(
            id=row.id,
            name=row.full_name or row.username,
            email=row.email,
        )
        for row in results
    ]


def create_single_employee(
    db: Session,
    req: EmployeeCreate,
    actor_id: int,
) -> EmployeeResponse:
    """Create/enroll a single employee record with audit trail.
    Ensures EID uniqueness and validates reporting manager user exists if specified.
    """
    cleaned_eid = req.eid.strip()
    cleaned_name = req.employee_name.strip()

    # Check for duplicate EID (case-insensitive)
    existing = db.scalar(select(Employee).where(Employee.eid.ilike(cleaned_eid)))
    if existing:
        raise ConflictError(f"Employee with ID '{cleaned_eid}' already exists.")

    manager_name: str | None = None
    raw_manager_name = req.raw_manager_name.strip() if req.raw_manager_name else None

    if req.manager_id is not None:
        mgr = db.scalar(select(User).where(User.id == req.manager_id, User.role == "Manager"))
        if not mgr:
            raise NotFoundError(f"Reporting Manager with ID {req.manager_id} not found.")
        manager_name = mgr.full_name or mgr.username
        if not raw_manager_name:
            raw_manager_name = manager_name

    new_emp = Employee(
        eid=cleaned_eid,
        employee_name=cleaned_name,
        joining_date=req.joining_date,
        manager_id=req.manager_id,
        raw_manager_name=raw_manager_name,
        is_active=req.is_active,
    )
    db.add(new_emp)
    db.flush()

    audit = AuditLog(
        user_id=actor_id,
        action="CREATE_EMPLOYEE",
        entity_type="employee",
        entity_id=new_emp.id,
        details={
            "eid": new_emp.eid,
            "employee_name": new_emp.employee_name,
            "joining_date": str(new_emp.joining_date),
            "manager_id": new_emp.manager_id,
            "raw_manager_name": new_emp.raw_manager_name,
            "is_active": new_emp.is_active,
        },
    )
    db.add(audit)
    db.commit()
    db.refresh(new_emp)

    return EmployeeResponse(
        id=new_emp.id,
        eid=new_emp.eid,
        employee_name=new_emp.employee_name,
        joining_date=new_emp.joining_date,
        resignation_date=new_emp.resignation_date,
        exit_date=new_emp.exit_date,
        manager_id=new_emp.manager_id,
        manager_name=manager_name,
        raw_manager_name=new_emp.raw_manager_name,
        is_active=new_emp.is_active,
        created_at=new_emp.created_at,
        updated_at=new_emp.updated_at,
    )
