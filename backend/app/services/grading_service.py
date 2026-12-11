from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import BadRequestError, ConflictError, ForbiddenError, NotFoundError
from app.db.models.audit_log import AuditLog
from app.db.models.employee import Employee
from app.db.models.grade import QuarterlyGrade, QuarterlyGradeHistory
from app.db.models.quarter import Quarter
from app.db.models.user import User
from app.schemas.grading import (
    EmployeeGradingItem,
    GradeReopenRequest,
    GradeReopenResponse,
    GradeSaveRequest,
    GradeSaveResponse,
    GradingSheetResponse,
    GradingStats,
    HistoricalQuarterGrade,
)
from app.services.quarter_service import (
    business_today,
    ensure_default_quarters,
    is_window_open,
    list_quarters,
    resolve_quarter,
    to_quarter_response,
)

ALLOWED_GRADES = {"Grade A", "Grade B", "Grade C", "Not Payable"}


def get_grading_sheet(
    db: Session,
    user: User,
    quarter_id: int | None = None,
    manager_id: int | None = None,
) -> GradingSheetResponse:
    if user.role not in ("Manager", "Payroll"):
        raise ForbiddenError("The grading sheet is available to Managers and Payroll only.")
    ensure_default_quarters(db)
    today = business_today()

    # 1. Resolve Quarter
    quarter = resolve_quarter(db, quarter_id, today)
    if not quarter:
        raise NotFoundError("No financial quarters configured.")

    quarter_summary = to_quarter_response(quarter, today)

    # 2. Determine Scope
    # Managers see only their own team; Payroll can view everyone or filter by manager.
    target_manager_id = user.id if user.role == "Manager" else manager_id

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
        reopen_comment = current_g.reopen_comment if current_g else None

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
                grade_revision=current_g.revision if current_g else None,
                reopen_comment=reopen_comment,
                status="Reopened" if reopen_comment else status,
                history=history,
            )
        )

    all_quarters = list_quarters(db)
    can_submit = user.role == "Manager" and quarter_summary.is_window_open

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


def _lock_quarter_for_grading(db: Session, quarter_id: int) -> Quarter:
    # Share the window lock across grading transactions, while serializing with window updates.
    quarter = db.scalar(select(Quarter).where(Quarter.id == quarter_id).with_for_update(read=True))
    if not quarter:
        raise NotFoundError(f"Quarter with ID {quarter_id} not found.")
    return quarter


def reopen_employee_grade(
    db: Session,
    user: User,
    quarter_id: int,
    employee_id: int,
    request: GradeReopenRequest,
) -> GradeReopenResponse:
    if user.role != "Payroll":
        raise ForbiddenError("Only Payroll can reopen a submitted grade.")

    quarter = _lock_quarter_for_grading(db, quarter_id)
    if not is_window_open(quarter, business_today()):
        raise BadRequestError("A grade can only be reopened while its grading window is open.")

    employee = db.scalar(select(Employee).where(Employee.id == employee_id).with_for_update())
    if not employee or not employee.is_active:
        raise NotFoundError("Active employee not found.")

    grade = db.scalar(
        select(QuarterlyGrade).where(
            QuarterlyGrade.quarter_id == quarter_id, QuarterlyGrade.employee_id == employee_id
        )
    )
    if grade is None:
        raise NotFoundError("No grade exists for this employee and quarter.")
    if grade.status != "Submitted" or grade.revision != request.revision:
        raise ConflictError("The grade has changed or is no longer submitted. Refresh the sheet.")

    grade.status = "Draft"
    grade.revision += 1
    grade.reopen_comment = request.comment
    history = QuarterlyGradeHistory(
        quarterly_grade_id=grade.id,
        grade=grade.grade,
        not_payable_reason=grade.not_payable_reason,
        status=grade.status,
        reopen_comment=request.comment,
        changed_by=user.id,
        changed_at=datetime.now(UTC),
    )
    db.add(history)
    db.flush()
    # Keep the comment with protected grade history. The audit event references that entry.
    db.add(
        AuditLog(
            user_id=user.id,
            action="grading_reopened",
            entity_type="QuarterlyGrade",
            entity_id=grade.id,
            details={
                "quarter_id": quarter_id,
                "employee_id": employee_id,
                "history_id": history.id,
            },
        )
    )
    db.commit()

    return GradeReopenResponse(
        quarter_id=quarter_id, employee_id=employee_id, message="Grade reopened for correction."
    )


def save_employee_grades(
    db: Session,
    user: User,
    request: GradeSaveRequest,
) -> GradeSaveResponse:
    if user.role != "Manager":
        raise ForbiddenError("Only Managers can submit quarterly grades.")

    quarter = _lock_quarter_for_grading(db, request.quarter_id)

    today = business_today()
    if not is_window_open(quarter, today):
        label = f"{quarter.financial_year} {quarter.quarter}"
        if quarter.grading_end_date is None or quarter.window_opened_at is None:
            reason = "has not been opened by Payroll yet"
        elif today < (quarter.grading_start_date or today):
            reason = f"opens on {quarter.grading_start_date.strftime('%d-%b-%Y')}"  # type: ignore[union-attr]
        else:
            reason = "is closed"
        raise BadRequestError(f"The grading window for {label} {reason}.")

    if not request.items:
        return GradeSaveResponse(
            quarter_id=quarter.id,
            saved_count=0,
            status=request.status,
            message="No grading entries provided.",
        )

    # Validate items and verify manager scoping
    emp_ids = [item.employee_id for item in request.items]
    if len(set(emp_ids)) != len(emp_ids):
        raise BadRequestError("Each employee can appear only once in a grading request.")
    # Lock in a consistent order so overlapping saves and reopening serialize per employee.
    employees = db.scalars(
        select(Employee).where(Employee.id.in_(emp_ids)).order_by(Employee.id).with_for_update()
    ).all()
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

        if not emp.is_active:
            raise BadRequestError(f"Employee {emp.eid} is inactive and cannot be graded.")

        # Manager scoping check (Rule 4: Verify object scope on every request)
        if emp.manager_id != user.id:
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
        if existing and existing.status == "Submitted":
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
            if existing.status == "Submitted":
                continue

            existing.grade = item.grade
            existing.not_payable_reason = item.not_payable_reason
            existing.graded_by = user.id
            existing.graded_at = now
            existing.status = request.status
            existing.revision += 1
            if request.status == "Submitted":
                existing.reopen_comment = None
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
