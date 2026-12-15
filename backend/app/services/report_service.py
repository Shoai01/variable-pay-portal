"""Reporting and Payroll Export Domain Service.

Stage 6 Implementation: Generates audited payout reports, safe Excel/CSV exports,
manager grading distribution analytics, and system audit trail exports.
"""

import csv
import io
import json
from datetime import UTC, date, datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import Any
from zoneinfo import ZoneInfo

import openpyxl
from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.core.errors import NotFoundError
from app.db.models.audit_log import AuditLog
from app.db.models.calculation import PayoutCalculation
from app.db.models.employee import Employee
from app.db.models.grade import QuarterlyGrade
from app.db.models.quarter import Quarter
from app.db.models.user import User
from app.schemas.report import (
    AuditEventItem,
    AuditReportResponse,
    ManagerComplianceItem,
    ManagerComplianceResponse,
    PayoutReportItem,
    PayoutReportResponse,
    PayoutReportSummary,
)

MONEY_PLACES = Decimal("0.01")

GRADING_EXPORT_STATUSES = ("Submitted",)
GRADING_EXPORT_COLUMNS = (
    # (header, column width)
    ("EID", 14),
    ("Employee Name", 28),
    ("Manager", 24),
    ("Manager Work Email", 32),
    ("Quarter", 12),
    ("Grade", 14),
    ("Not Payable Reason", 44),
    ("Submitted On", 16),
    ("Join Date", 16),
    ("Exit Date", 16),
)


def _sanitize_for_export(val: Any) -> Any:
    """Prepend single quote to values starting with formula triggers (=, +, -, @)
    to prevent formula injection in Microsoft Excel / LibreOffice."""
    if val is None:
        return ""
    if isinstance(val, (int, float, Decimal)):
        return val
    s = str(val).strip()
    if s and s[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{s}"
    return s


def _business_date(value: datetime | None) -> date | None:
    """Calendar date of a stored UTC timestamp in the business time zone."""
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    return value.astimezone(ZoneInfo(get_settings().business_timezone)).date()


def generate_grading_export(db: Session, quarter_id: int, user: User) -> tuple[bytes, str]:
    """Build the Payroll Excel export of one quarter's grades and audit the download.

    The manager name and email identify the grade submitter. Employment dates come
    from the employee record.
    """
    quarter = db.get(Quarter, quarter_id)
    if not quarter:
        raise NotFoundError("Quarter not found.")

    rows = (
        db.query(QuarterlyGrade, Employee, User)
        .join(Employee, Employee.id == QuarterlyGrade.employee_id)
        .join(User, User.id == QuarterlyGrade.graded_by)
        .filter(
            QuarterlyGrade.quarter_id == quarter.id,
            QuarterlyGrade.status.in_(GRADING_EXPORT_STATUSES),
        )
        .order_by(Employee.eid)
        .all()
    )

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = f"Grades {quarter.financial_year} {quarter.quarter}"
    ws.append([header for header, _ in GRADING_EXPORT_COLUMNS])
    for index, (_, width) in enumerate(GRADING_EXPORT_COLUMNS, start=1):
        ws.cell(row=1, column=index).font = Font(bold=True)
        ws.column_dimensions[openpyxl.utils.get_column_letter(index)].width = width
    ws.freeze_panes = "A2"

    quarter_label = f"{quarter.financial_year} {quarter.quarter}"
    for grade, employee, manager in rows:
        text_values = (
            employee.eid,
            employee.employee_name,
            manager.full_name or manager.username,
            manager.email,
            quarter_label,
            grade.grade,
            grade.not_payable_reason,
        )
        date_values = (
            _business_date(grade.graded_at),
            employee.joining_date,
            employee.exit_date,
        )
        # Control characters would make openpyxl reject the whole file.
        ws.append(
            [
                *(_sanitize_for_export(ILLEGAL_CHARACTERS_RE.sub("", v or "")) for v in text_values),
                *date_values,
            ]
        )
        for cell in ws[ws.max_row][len(text_values) :]:
            cell.number_format = "yyyy-mm-dd"

    buffer = io.BytesIO()
    wb.save(buffer)

    db.add(
        AuditLog(
            user_id=user.id,
            action="grading_export_downloaded",
            entity_type="Quarter",
            entity_id=quarter.id,
            details={
                "financial_year": quarter.financial_year,
                "quarter": quarter.quarter,
                "row_count": len(rows),
            },
        )
    )
    db.commit()

    return buffer.getvalue(), f"Grades_{quarter.financial_year}_{quarter.quarter}.xlsx"


def get_payout_report(db: Session, quarter_id: int) -> PayoutReportResponse:
    """Retrieve line-by-line payout calculations and summary metrics for a quarter."""
    quarter = db.get(Quarter, quarter_id)
    if not quarter:
        raise NotFoundError("Quarter not found.")

    calcs = (
        db.query(PayoutCalculation)
        .options(
            joinedload(PayoutCalculation.employee),
            joinedload(PayoutCalculation.policy_version),
        )
        .filter(PayoutCalculation.quarter_id == quarter.id)
        .order_by(PayoutCalculation.id)
        .all()
    )

    if not calcs:
        return PayoutReportResponse(
            summary=None,
            items=[],
        )

    # Resolve manager names in batch
    manager_ids = {c.employee.manager_id for c in calcs if c.employee and c.employee.manager_id}
    managers = {u.id: u.full_name or u.username for u in db.query(User).filter(User.id.in_(manager_ids)).all()}

    items: list[PayoutReportItem] = []
    total_payout = Decimal("0.00")
    paid_count = 0
    excluded_count = 0
    max_payout = Decimal("0.00")
    min_payout = Decimal("999999999.00") if calcs else Decimal("0.00")

    quarter_label = f"{quarter.financial_year} {quarter.quarter}"

    for c in calcs:
        emp = c.employee
        mgr_name = (
            managers.get(emp.manager_id)
            if (emp and emp.manager_id)
            else (emp.raw_manager_name if emp else "Unassigned")
        ) or "Unassigned"

        snapshot = c.input_snapshot or {}
        grade_val = str(snapshot.get("grade") or "-")
        base_sal = Decimal(str(snapshot.get("annual_base_salary") or "0.00"))
        reason_val = snapshot.get("reason")

        item = PayoutReportItem(
            calculation_id=c.id,
            employee_id=c.employee_id,
            eid=emp.eid if emp else "N/A",
            employee_name=emp.employee_name if emp else "Unknown",
            manager_name=mgr_name,
            quarter_label=quarter_label,
            policy_version=c.policy_version.version if c.policy_version else "Unknown",
            base_salary=base_sal,
            eligible_amount=c.eligible_amount,
            grade=grade_val,
            grade_factor=c.grade_factor or Decimal("0.0000"),
            company_factor=c.company_factor or Decimal("0.0000"),
            performance_factor=c.performance_factor or Decimal("0.0000"),
            proration_factor=c.proration_factor or Decimal("0.0000"),
            calculated_amount=c.calculated_amount,
            status=c.status,
            reason=reason_val,
            calculated_at=c.created_at,
        )
        items.append(item)

        if c.status == "Calculated":
            paid_count += 1
            total_payout += c.calculated_amount
            if c.calculated_amount > max_payout:
                max_payout = c.calculated_amount
            if c.calculated_amount < min_payout:
                min_payout = c.calculated_amount
        else:
            excluded_count += 1

    if paid_count == 0:
        min_payout = Decimal("0.00")

    avg_payout = (
        (total_payout / Decimal(paid_count)).quantize(MONEY_PLACES, rounding=ROUND_HALF_UP)
        if paid_count > 0
        else Decimal("0.00")
    )

    summary = PayoutReportSummary(
        quarter_id=quarter.id,
        quarter_label=quarter_label,
        policy_version=calcs[0].policy_version.version if calcs and calcs[0].policy_version else "Unknown",
        total_employees=len(calcs),
        paid_employees_count=paid_count,
        excluded_employees_count=excluded_count,
        total_payout_amount=total_payout,
        average_payout_amount=avg_payout,
        max_payout_amount=max_payout,
        min_payout_amount=min_payout,
    )

    return PayoutReportResponse(summary=summary, items=items)


def generate_payout_excel(db: Session, quarter_id: int) -> tuple[bytes, str]:
    """Generate a styled, formula-sanitized Excel workbook (.xlsx) for payroll disbursement."""
    report = get_payout_report(db, quarter_id)
    quarter = db.get(Quarter, quarter_id)
    q_label = f"{quarter.financial_year}_{quarter.quarter}" if quarter else f"quarter_{quarter_id}"

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = f"Payouts_{q_label}"

    # Styles
    font_header = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
    fill_header = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
    font_title = Font(name="Calibri", size=14, bold=True, color="0F172A")
    font_bold = Font(name="Calibri", size=10, bold=True)
    font_regular = Font(name="Calibri", size=10)
    border_thin = Border(
        left=Side(style="thin", color="CBD5E1"),
        right=Side(style="thin", color="CBD5E1"),
        top=Side(style="thin", color="CBD5E1"),
        bottom=Side(style="thin", color="CBD5E1"),
    )
    align_center = Alignment(horizontal="center", vertical="center")
    align_right = Alignment(horizontal="right", vertical="center")
    align_left = Alignment(horizontal="left", vertical="center")

    # Title block
    ws["A1"] = f"Variable Pay Payout Report - {report.summary.quarter_label if report.summary else q_label}"
    ws["A1"].font = font_title
    ws["A2"] = f"Governing Policy: {report.summary.policy_version if report.summary else 'N/A'} | Total Payout: ₹ {report.summary.total_payout_amount if report.summary else 0}"
    ws["A2"].font = font_regular

    headers = [
        "EID",
        "Employee Name",
        "Manager",
        "Base CTC (Annual)",
        "Quarter Target",
        "Grade",
        "Individual %",
        "Company %",
        "Combined Factor",
        "Proration %",
        "Final Variable Pay",
        "Status",
        "Exclusion Reason",
    ]

    # Write header row at row 4
    for col_idx, h in enumerate(headers, start=1):
        cell = ws.cell(row=4, column=col_idx, value=h)
        cell.font = font_header
        cell.fill = fill_header
        cell.alignment = align_center
        cell.border = border_thin

    # Write items
    current_row = 5
    for item in report.items:
        ws.cell(row=current_row, column=1, value=_sanitize_for_export(item.eid)).alignment = align_center
        ws.cell(row=current_row, column=2, value=_sanitize_for_export(item.employee_name)).alignment = align_left
        ws.cell(row=current_row, column=3, value=_sanitize_for_export(item.manager_name)).alignment = align_left
        
        c_base = ws.cell(row=current_row, column=4, value=float(item.base_salary))
        c_base.number_format = "#,##0.00"
        c_base.alignment = align_right

        c_target = ws.cell(row=current_row, column=5, value=float(item.eligible_amount))
        c_target.number_format = "#,##0.00"
        c_target.alignment = align_right

        ws.cell(row=current_row, column=6, value=_sanitize_for_export(item.grade)).alignment = align_center
        
        c_ind = ws.cell(row=current_row, column=7, value=float(item.grade_factor))
        c_ind.number_format = "0.0%"
        c_ind.alignment = align_right

        c_comp = ws.cell(row=current_row, column=8, value=float(item.company_factor))
        c_comp.number_format = "0.0%"
        c_comp.alignment = align_right

        c_comb = ws.cell(row=current_row, column=9, value=float(item.performance_factor))
        c_comb.number_format = "0.0000"
        c_comb.alignment = align_right

        c_pror = ws.cell(row=current_row, column=10, value=float(item.proration_factor))
        c_pror.number_format = "0.0%"
        c_pror.alignment = align_right

        c_pay = ws.cell(row=current_row, column=11, value=float(item.calculated_amount))
        c_pay.number_format = "#,##0.00"
        c_pay.font = font_bold
        c_pay.alignment = align_right

        ws.cell(row=current_row, column=12, value=_sanitize_for_export(item.status)).alignment = align_center
        ws.cell(row=current_row, column=13, value=_sanitize_for_export(item.reason or "")).alignment = align_left

        for col_idx in range(1, 14):
            ws.cell(row=current_row, column=col_idx).border = border_thin
            ws.cell(row=current_row, column=col_idx).font = font_regular if col_idx != 11 else font_bold

        current_row += 1

    # Auto-fit column widths
    column_widths = [14, 22, 20, 18, 16, 14, 14, 14, 16, 14, 20, 14, 30]
    for idx, width in enumerate(column_widths, start=1):
        col_letter = openpyxl.utils.get_column_letter(idx)
        ws.column_dimensions[col_letter].width = width

    buffer = io.BytesIO()
    wb.save(buffer)
    filename = f"Variable_Pay_Disbursement_{q_label}.xlsx"
    return buffer.getvalue(), filename


def generate_payout_csv(db: Session, quarter_id: int) -> tuple[bytes, str]:
    """Generate a formula-sanitized CSV export for payroll and HRMS imports."""
    report = get_payout_report(db, quarter_id)
    quarter = db.get(Quarter, quarter_id)
    q_label = f"{quarter.financial_year}_{quarter.quarter}" if quarter else f"quarter_{quarter_id}"

    output = io.StringIO()
    writer = csv.writer(output)

    writer.writerow([
        "EID",
        "Employee Name",
        "Manager",
        "Base CTC Annual",
        "Quarter Target Amount",
        "Performance Grade",
        "Grade Multiplier",
        "Company Factor",
        "Combined Factor",
        "Proration Factor",
        "Final Variable Pay",
        "Status",
        "Exclusion Reason",
    ])

    for item in report.items:
        writer.writerow([
            _sanitize_for_export(item.eid),
            _sanitize_for_export(item.employee_name),
            _sanitize_for_export(item.manager_name),
            str(item.base_salary),
            str(item.eligible_amount),
            _sanitize_for_export(item.grade),
            str(item.grade_factor),
            str(item.company_factor),
            str(item.performance_factor),
            str(item.proration_factor),
            str(item.calculated_amount),
            _sanitize_for_export(item.status),
            _sanitize_for_export(item.reason or ""),
        ])

    filename = f"Variable_Pay_Disbursement_{q_label}.csv"
    return output.getvalue().encode("utf-8"), filename


def get_manager_compliance_report(db: Session, quarter_id: int) -> ManagerComplianceResponse:
    """Analyze manager grading submission progress and grade distribution for a quarter."""
    quarter = db.get(Quarter, quarter_id)
    if not quarter:
        raise NotFoundError("Quarter not found.")

    quarter_label = f"{quarter.financial_year} {quarter.quarter}"

    # Load all managers
    managers = db.query(User).filter(User.role == "Manager").order_by(User.full_name, User.username).all()
    employees = db.query(Employee).filter(Employee.is_active.is_(True)).all()
    grades = db.query(QuarterlyGrade).filter(QuarterlyGrade.quarter_id == quarter.id).all()
    grades_by_emp = {g.employee_id: g for g in grades}

    # Group employees by manager
    mgr_reports: dict[int, list[Employee]] = {m.id: [] for m in managers}
    unassigned: list[Employee] = []

    for emp in employees:
        if emp.manager_id and emp.manager_id in mgr_reports:
            mgr_reports[emp.manager_id].append(emp)
        else:
            unassigned.append(emp)

    items: list[ManagerComplianceItem] = []
    total_reps = len(employees)
    total_graded = 0

    for m in managers:
        reports = mgr_reports.get(m.id, [])
        if not reports:
            continue

        graded_count = 0
        grade_a = 0
        grade_b = 0
        grade_c = 0
        grade_d = 0
        not_payable = 0

        for r in reports:
            g = grades_by_emp.get(r.id)
            if g and g.status == "Submitted":
                graded_count += 1
                total_graded += 1
                if g.grade == "Grade A":
                    grade_a += 1
                elif g.grade == "Grade B":
                    grade_b += 1
                elif g.grade == "Grade C":
                    grade_c += 1
                elif g.grade == "Grade D":
                    grade_d += 1
                elif g.grade == "Not Payable":
                    not_payable += 1

        pending_count = len(reports) - graded_count
        comp_pct = (
            (Decimal(graded_count) / Decimal(len(reports)) * Decimal("100")).quantize(
                Decimal("0.1"), rounding=ROUND_HALF_UP
            )
            if reports
            else Decimal("0.0")
        )

        items.append(
            ManagerComplianceItem(
                manager_id=m.id,
                manager_name=m.full_name or m.username,
                total_reports=len(reports),
                graded_count=graded_count,
                pending_count=pending_count,
                completion_percentage=comp_pct,
                grade_a_count=grade_a,
                grade_b_count=grade_b,
                grade_c_count=grade_c,
                grade_d_count=grade_d,
                not_payable_count=not_payable,
            )
        )

    overall_pct = (
        (Decimal(total_graded) / Decimal(total_reps) * Decimal("100")).quantize(
            Decimal("0.1"), rounding=ROUND_HALF_UP
        )
        if total_reps > 0
        else Decimal("0.0")
    )

    return ManagerComplianceResponse(
        quarter_label=quarter_label,
        total_managers=len(items),
        total_employees=total_reps,
        total_graded=total_graded,
        overall_completion_percentage=overall_pct,
        items=items,
    )


def get_audit_trail_report(
    db: Session,
    entity_type: str | None = None,
    action: str | None = None,
    limit: int = 200,
) -> AuditReportResponse:
    """Retrieve chronological audit trail log of system actions."""
    q = db.query(AuditLog)

    if entity_type:
        q = q.filter(AuditLog.entity_type == entity_type)
    if action:
        q = q.filter(AuditLog.action.ilike(f"%{action}%"))

    total = q.count()
    logs = q.order_by(AuditLog.created_at.desc()).limit(limit).all()

    user_ids = {log.user_id for log in logs if log.user_id}
    users = {u.id: u for u in db.query(User).filter(User.id.in_(user_ids)).all()} if user_ids else {}

    events = [
        AuditEventItem(
            id=log.id,
            action=log.action,
            entity_type=log.entity_type,
            entity_id=log.entity_id,
            username=users[log.user_id].username if log.user_id and log.user_id in users else "System",
            user_role=users[log.user_id].role if log.user_id and log.user_id in users else "System",
            details=log.details,
            created_at=log.created_at,
        )
        for log in logs
    ]

    return AuditReportResponse(total_events=total, events=events)


def generate_audit_csv(
    db: Session,
    entity_type: str | None = None,
    action: str | None = None,
) -> tuple[bytes, str]:
    """Generate a formula-sanitized CSV export of the system audit trail."""
    report = get_audit_trail_report(db, entity_type=entity_type, action=action, limit=1000)
    output = io.StringIO()
    writer = csv.writer(output)

    writer.writerow([
        "Event ID",
        "Timestamp UTC",
        "Username",
        "Role",
        "Action",
        "Entity Type",
        "Entity ID",
        "Details",
    ])

    for ev in report.events:
        details_text = json.dumps(ev.details) if ev.details else ""
        writer.writerow([
            ev.id,
            ev.created_at.isoformat(),
            _sanitize_for_export(ev.username),
            _sanitize_for_export(ev.user_role),
            _sanitize_for_export(ev.action),
            _sanitize_for_export(ev.entity_type),
            ev.entity_id or "",
            _sanitize_for_export(details_text),
        ])

    return output.getvalue().encode("utf-8"), "System_Audit_Trail.csv"

