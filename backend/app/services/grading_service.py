from datetime import UTC, date, datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import BadRequestError, ForbiddenError, NotFoundError
from app.db.models.audit_log import AuditLog
from app.db.models.employee import Employee
from app.db.models.grade import QuarterlyGrade, QuarterlyGradeHistory
from app.db.models.quarter import Quarter
from app.db.models.user import User
from app.schemas.grading import (
    EmployeeGradingItem,
    GradeSaveRequest,
    GradeSaveResponse,
    GradingSheetResponse,
    GradingStats,
    HistoricalQuarterGrade,
    QuarterResponse,
)

ALLOWED_GRADES = {"Grade A", "Grade B", "Grade C", "Not Payable"}


def ensure_default_quarters(db: Session) -> None:
    """Seed standard financial quarters if the quarters table is empty."""
    existing_count = db.scalar(select(func.count(Quarter.id))) or 0
    if existing_count > 0:
        return

    # Seed FY26 (for history) and FY27 quarters (active operations)
    default_quarters = [
        Quarter(
            financial_year="FY26",
            quarter="Q1",
            start_date=date(2025, 4, 1),
            end_date=date(2025, 6, 30),
            grading_start_date=date(2025, 7, 1),
            grading_end_date=date(2025, 7, 21),
            is_active=False,
        ),
        Quarter(
            financial_year="FY26",
            quarter="Q2",
            start_date=date(2025, 7, 1),
            end_date=date(2025, 9, 30),
            grading_start_date=date(2025, 10, 1),
            grading_end_date=date(2025, 10, 21),
            is_active=False,
        ),
        Quarter(
            financial_year="FY26",
            quarter="Q3",
            start_date=date(2025, 10, 1),
            end_date=date(2025, 12, 31),
            grading_start_date=date(2026, 1, 1),
            grading_end_date=date(2026, 1, 21),
            is_active=False,
        ),
        Quarter(
            financial_year="FY26",
            quarter="Q4",
            start_date=date(2026, 1, 1),
            end_date=date(2026, 3, 31),
            grading_start_date=date(2026, 4, 1),
            grading_end_date=date(2026, 4, 21),
            is_active=False,
        ),
        Quarter(
            financial_year="FY27",
            quarter="Q1",
            start_date=date(2026, 4, 1),
            end_date=date(2026, 6, 30),
            grading_start_date=date(2026, 7, 1),
            grading_end_date=date(2026, 7, 21),
            is_active=False,
        ),
        Quarter(
            financial_year="FY27",
            quarter="Q2",
            start_date=date(2026, 7, 1),
            end_date=date(2026, 9, 30),
            # Set grading window open for active operations
            grading_start_date=date(2026, 10, 1),
            grading_end_date=date(2026, 11, 20),
            is_active=True,
        ),
        Quarter(
            financial_year="FY27",
            quarter="Q3",
            start_date=date(2026, 10, 1),
            end_date=date(2026, 12, 31),
            grading_start_date=date(2027, 1, 1),
            grading_end_date=date(2027, 1, 21),
            is_active=False,
        ),
        Quarter(
            financial_year="FY27",
            quarter="Q4",
            start_date=date(2027, 1, 1),
            end_date=date(2027, 3, 31),
            grading_start_date=date(2027, 4, 1),
            grading_end_date=date(2027, 4, 21),
            is_active=False,
        ),
    ]
    db.add_all(default_quarters)
    db.commit()


def to_quarter_response(quarter: Quarter, today: date | None = None) -> QuarterResponse:
    today = today or date.today()
    is_open = quarter.grading_start_date <= today <= quarter.grading_end_date
    days_left = None
    if is_open:
        days_left = max(0, (quarter.grading_end_date - today).days)
    elif today > quarter.grading_end_date:
        days_left = 0

    return QuarterResponse(
        id=quarter.id,
        financial_year=quarter.financial_year,
        quarter=quarter.quarter,
        start_date=quarter.start_date,
        end_date=quarter.end_date,
        grading_start_date=quarter.grading_start_date,
        grading_end_date=quarter.grading_end_date,
        is_active=quarter.is_active,
        is_window_open=is_open,
        days_remaining=days_left,
    )


def list_quarters(db: Session) -> list[QuarterResponse]:
    ensure_default_quarters(db)
    today = date.today()
    quarters = db.scalars(select(Quarter).order_by(Quarter.start_date.asc())).all()
    return [to_quarter_response(q, today) for q in quarters]


def get_grading_sheet(
    db: Session,
    user: User,
    quarter_id: int | None = None,
    manager_id: int | None = None,
) -> GradingSheetResponse:
    ensure_default_quarters(db)
    today = date.today()

    # 1. Resolve Quarter
    if quarter_id is not None:
        quarter = db.scalar(select(Quarter).where(Quarter.id == quarter_id))
        if not quarter:
            raise NotFoundError(f"Quarter with ID {quarter_id} not found.")
    else:
        quarter = db.scalar(
            select(Quarter).where(Quarter.is_active.is_(True)).order_by(Quarter.id.desc()).limit(1)
        )
        if not quarter:
            quarter = db.scalar(select(Quarter).order_by(Quarter.id.desc()).limit(1))
            if not quarter:
                raise NotFoundError("No financial quarters configured.")

    quarter_summary = to_quarter_response(quarter, today)

    # 2. Determine Scope
    target_manager_id: int | None = None
    if user.role == "Manager":
        target_manager_id = user.id
    elif user.role in ("Admin", "Payroll"):
        target_manager_id = manager_id

    # 3. Retrieve Employees
    emp_query = (
        select(Employee, User.full_name.label("mgr_name"))
        .outerjoin(User, Employee.manager_id == User.id)
        .where(Employee.is_active.is_(True))
    )
    if target_manager_id is not None:
        emp_query = emp_query.where(Employee.manager_id == target_manager_id)

    emp_query = emp_query.order_by(Employee.eid.asc())
    emp_rows = db.execute(emp_query).all()
    employees = [r[0] for r in emp_rows]
    manager_names = {r[0].id: r[1] for r in emp_rows}

    # 4. Retrieve Previous 4 Quarters for Historical Context
    prev_quarters = db.scalars(
        select(Quarter)
        .where(Quarter.start_date < quarter.start_date)
        .order_by(Quarter.start_date.desc())
        .limit(4)
    ).all()
    # Order chronologically for display
    prev_quarters = sorted(prev_quarters, key=lambda q: q.start_date)

    # 5. Retrieve Grades for the Employees
    emp_ids = [e.id for e in employees]
    grade_map: dict[tuple[int, int], QuarterlyGrade] = {}
    if emp_ids:
        all_q_ids = [quarter.id] + [pq.id for pq in prev_quarters]
        grades = db.scalars(
            select(QuarterlyGrade).where(
                QuarterlyGrade.employee_id.in_(emp_ids),
                QuarterlyGrade.quarter_id.in_(all_q_ids),
            )
        ).all()
        for g in grades:
            grade_map[(g.employee_id, g.quarter_id)] = g

    # 6. Build Employee Items & Stats
    items: list[EmployeeGradingItem] = []
    draft_count = 0
    submitted_count = 0
    unassigned_count = 0

    for emp in employees:
        current_g = grade_map.get((emp.id, quarter.id))
        status = current_g.status if current_g else "Unassigned"
        grade_val = current_g.grade if current_g else None
        reason_val = current_g.not_payable_reason if current_g else None

        if status == "Submitted":
            submitted_count += 1
        elif status == "Draft":
            draft_count += 1
        else:
            unassigned_count += 1

        history: list[HistoricalQuarterGrade] = []
        for pq in prev_quarters:
            past_g = grade_map.get((emp.id, pq.id))
            history.append(
                HistoricalQuarterGrade(
                    quarter_label=f"{pq.financial_year} {pq.quarter}",
                    grade=past_g.grade if past_g else None,
                )
            )

        items.append(
            EmployeeGradingItem(
                employee_id=emp.id,
                eid=emp.eid,
                employee_name=emp.employee_name,
                joining_date=emp.joining_date,
                manager_id=emp.manager_id,
                manager_name=manager_names.get(emp.id),
                current_grade_id=current_g.id if current_g else None,
                grade=grade_val,
                not_payable_reason=reason_val,
                status=status,
                history=history,
            )
        )

    all_quarters = list_quarters(db)
    can_submit = (user.role in ("Manager", "Admin")) and quarter_summary.is_window_open

    return GradingSheetResponse(
        quarter=quarter_summary,
        employees=items,
        stats=GradingStats(
            total_employees=len(employees),
            submitted_count=submitted_count,
            draft_count=draft_count,
            unassigned_count=unassigned_count,
        ),
        can_submit=can_submit,
        available_quarters=all_quarters,
    )


def save_employee_grades(
    db: Session,
    user: User,
    request: GradeSaveRequest,
) -> GradeSaveResponse:
    if user.role not in ("Manager", "Admin"):
        raise ForbiddenError("Only Managers and Administrators can submit quarterly grades.")

    quarter = db.scalar(select(Quarter).where(Quarter.id == request.quarter_id))
    if not quarter:
        raise NotFoundError(f"Quarter with ID {request.quarter_id} not found.")

    today = date.today()
    if not (quarter.grading_start_date <= today <= quarter.grading_end_date):
        raise BadRequestError(
            f"The grading window for {quarter.financial_year} {quarter.quarter} is closed "
            f"(closed on {quarter.grading_end_date.strftime('%d-%b-%Y')})."
        )

    if not request.items:
        return GradeSaveResponse(
            quarter_id=quarter.id,
            saved_count=0,
            status=request.status,
            message="No grading entries provided.",
        )

    # Validate items and verify manager scoping
    emp_ids = [item.employee_id for item in request.items]
    employees = db.scalars(select(Employee).where(Employee.id.in_(emp_ids))).all()
    emp_by_id = {e.id: e for e in employees}

    # Retrieve existing grades
    existing_grades = db.scalars(
        select(QuarterlyGrade).where(
            QuarterlyGrade.quarter_id == quarter.id,
            QuarterlyGrade.employee_id.in_(emp_ids),
        )
    ).all()
    existing_map = {g.employee_id: g for g in existing_grades}

    for item in request.items:
        emp = emp_by_id.get(item.employee_id)
        if not emp:
            raise NotFoundError(f"Employee with ID {item.employee_id} not found.")

        # Manager scoping check (Rule 4: Verify object scope on every request)
        if user.role == "Manager" and emp.manager_id != user.id:
            raise ForbiddenError(
                f"Access denied: You are not authorized to grade employee {emp.eid}."
            )

        if item.grade is not None:
            if item.grade not in ALLOWED_GRADES:
                raise BadRequestError(
                    f"Invalid grade '{item.grade}' for {emp.eid}. "
                    f"Approved options are: {', '.join(sorted(ALLOWED_GRADES))}."
                )

            if item.grade == "Not Payable":
                clean_reason = (item.not_payable_reason or "").strip()
                if not clean_reason:
                    raise BadRequestError(
                        f"A non-empty justification reason is required for employee {emp.eid} "
                        "when selecting 'Not Payable'."
                    )
                if len(clean_reason) > 255:
                    raise BadRequestError(
                        f"Reason for 'Not Payable' on employee {emp.eid} exceeds 255 characters."
                    )
                item.not_payable_reason = clean_reason
            else:
                item.not_payable_reason = None

        # Manager submission immutability check:
        # Once submitted, a manager cannot modify an employee's grade or revert to draft.
        existing = existing_map.get(item.employee_id)
        if existing and existing.status == "Submitted" and user.role == "Manager":
            grade_changed = item.grade != existing.grade
            reason_changed = (item.not_payable_reason or "") != (existing.not_payable_reason or "")
            reverting_draft = request.status == "Draft"

            if grade_changed or reason_changed or reverting_draft:
                raise BadRequestError(
                    f"Grade for employee {emp.eid} has already been submitted and "
                    "cannot be modified."
                )

    saved_count = 0
    now = datetime.now(UTC)

    for item in request.items:
        if item.grade is None:
            continue

        existing = existing_map.get(item.employee_id)
        if existing:
            # Skip unchanged submitted grades for managers without duplicate history
            if existing.status == "Submitted" and user.role == "Manager":
                continue

            existing.grade = item.grade
            existing.not_payable_reason = item.not_payable_reason
            existing.graded_by = user.id
            existing.graded_at = now
            existing.status = request.status
            db.flush()
            grade_id = existing.id
        else:
            new_grade = QuarterlyGrade(
                employee_id=item.employee_id,
                quarter_id=quarter.id,
                grade=item.grade,
                not_payable_reason=item.not_payable_reason,
                graded_by=user.id,
                graded_at=now,
                status=request.status,
            )
            db.add(new_grade)
            db.flush()
            grade_id = new_grade.id

        # Record immutable audit history
        history_entry = QuarterlyGradeHistory(
            quarterly_grade_id=grade_id,
            grade=item.grade,
            not_payable_reason=item.not_payable_reason,
            status=request.status,
            changed_by=user.id,
            changed_at=now,
        )
        db.add(history_entry)
        saved_count += 1

    if saved_count == 0:
        return GradeSaveResponse(
            quarter_id=quarter.id,
            saved_count=0,
            status=request.status,
            message=(
                "No grade updates applied. All specified employee grades are already submitted "
                "and finalized."
            ),
        )

    # Record system audit trail
    audit_action = "grading_submitted" if request.status == "Submitted" else "grading_draft_saved"
    audit_log = AuditLog(
        user_id=user.id,
        action=audit_action,
        entity_type="QuarterlyGrade",
        entity_id=quarter.id,
        details={
            "financial_year": quarter.financial_year,
            "quarter": quarter.quarter,
            "status": request.status,
            "saved_count": saved_count,
        },
    )
    db.add(audit_log)
    db.commit()

    return GradeSaveResponse(
        quarter_id=quarter.id,
        saved_count=saved_count,
        status=request.status,
        message=(
            f"Successfully {request.status.lower()} {saved_count} "
            f"employee grade{'s' if saved_count != 1 else ''} for "
            f"{quarter.financial_year} {quarter.quarter}."
        ),
    )
