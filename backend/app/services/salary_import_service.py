import csv
import io
import re
from datetime import UTC, date, datetime
from decimal import Decimal, InvalidOperation

import openpyxl
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import BadRequestError
from app.db.models.audit_log import AuditLog
from app.db.models.employee import Employee
from app.db.models.salary_history import SalaryHistory
from app.schemas.salary_history import (
    SalaryImportCommitItem,
    SalaryImportCommitResponse,
    SalaryImportPreviewResponse,
    SalaryImportRow,
)

MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB
MAX_ROW_COUNT = 5000


def _parse_date(val: object) -> date | None:
    if val is None or val == "":
        return None
    if isinstance(val, date) and not isinstance(val, datetime):
        return val
    if isinstance(val, datetime):
        return val.date()

    val_str = str(val).strip()
    if not val_str:
        return None

    formats = [
        "%Y-%m-%d",
        "%d/%m/%Y",
        "%d-%m-%Y",
        "%m/%d/%Y",
        "%d.%m.%Y",
        "%Y/%m/%d",
    ]
    for fmt in formats:
        try:
            return datetime.strptime(val_str, fmt).date()
        except ValueError:
            pass
    raise ValueError(f"Invalid date format '{val_str}'. Expected YYYY-MM-DD or DD/MM/YYYY.")


def _normalize_header(header: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9]", "", str(header).lower())
    if "increment" in cleaned or "incpct" in cleaned or "hike" in cleaned:
        return "increment_percentage"
    if "salary" in cleaned or "ctc" in cleaned or "base" in cleaned or "amount" in cleaned:
        return "salary_amount"
    if "year" in cleaned or "financial" in cleaned or "fy" in cleaned:
        return "financial_year"
    if "effective" in cleaned or "effect" in cleaned or "date" in cleaned:
        return "effective_date"
    if "eid" in cleaned or "empid" in cleaned or "employeeid" in cleaned:
        return "eid"
    if "name" in cleaned or "employee" in cleaned:
        return "employee_name"
    return cleaned


def generate_salary_template_bytes() -> bytes:
    """Generate a downloadable sample Excel workbook (.xlsx) with 3 separate sheets (FY24, FY25, FY26)
    plus an Instructions tab, so each employee is listed once per yearly tab."""
    wb = openpyxl.Workbook()

    year_configs = [
        (
            "FY24",
            [
                ["AE-1001", "Rohan Sharma", "750000.00", "8.50", "2023-04-01"],
                ["AE-1002", "Priya Deshmukh", "850000.00", "9.00", "2023-04-01"],
                ["AE-1003", "Vikram Patel", "950000.00", "8.50", "2023-04-01"],
            ],
        ),
        (
            "FY25",
            [
                ["AE-1001", "Rohan Sharma", "825000.00", "10.00", "2024-04-01"],
                ["AE-1002", "Priya Deshmukh", "935000.00", "10.00", "2024-04-01"],
                ["AE-1003", "Vikram Patel", "1054500.00", "11.00", "2024-04-01"],
            ],
        ),
        (
            "FY26",
            [
                ["AE-1001", "Rohan Sharma", "924000.00", "12.00", "2025-04-01"],
                ["AE-1002", "Priya Deshmukh", "1047200.00", "12.00", "2025-04-01"],
                ["AE-1003", "Vikram Patel", "1191585.00", "13.00", "2025-04-01"],
            ],
        ),
    ]

    header_fill = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
    header_font = Font(name="Arial", size=10, bold=True, color="FFFFFF")
    cell_font = Font(name="Arial", size=9)
    thin_border = Border(
        left=Side(style="thin", color="CBD5E1"),
        right=Side(style="thin", color="CBD5E1"),
        top=Side(style="thin", color="CBD5E1"),
        bottom=Side(style="thin", color="CBD5E1"),
    )
    headers = [
        "EID",
        "Employee Name (Optional)",
        "Salary Amount",
        "Increment % (Optional)",
        "Effective Date",
    ]

    for idx, (year_name, sample_rows) in enumerate(year_configs):
        if idx == 0:
            ws = wb.active
            ws.title = year_name
        else:
            ws = wb.create_sheet(title=year_name)

        ws.append(headers)
        for row in sample_rows:
            ws.append(row)

        for col_idx in range(1, len(headers) + 1):
            cell = ws.cell(row=1, column=col_idx)
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)

        for row_idx in range(2, len(sample_rows) + 2):
            for col_idx in range(1, len(headers) + 1):
                cell = ws.cell(row=row_idx, column=col_idx)
                cell.font = cell_font
                cell.border = thin_border
                if col_idx in (1, 5):
                    cell.alignment = Alignment(horizontal="center")
                elif col_idx in (3, 4):
                    cell.alignment = Alignment(horizontal="right")
                else:
                    cell.alignment = Alignment(horizontal="left")

        col_widths = {1: 14, 2: 24, 3: 18, 4: 22, 5: 18}
        for col_idx, width in col_widths.items():
            ws.column_dimensions[openpyxl.utils.get_column_letter(col_idx)].width = width

    # Add Instructions Sheet
    ws_notes = wb.create_sheet(title="Instructions")
    instructions = [
        ["Field / Sheet", "Mandatory", "Format / Description", "Example"],
        ["Sheet Name", "Yes", "Each sheet tab represents the financial year (e.g. FY24, FY25, FY26).", "FY25"],
        ["EID", "Yes", "Employee ID matching the active company directory.", "EMP001"],
        ["Employee Name", "No", "Reference employee name for human review.", "Aarav Sharma"],
        ["Salary Amount", "Yes", "Annual gross salary for this financial year as a non-negative decimal.", "825000.00"],
        ["Increment %", "No", "Annual increment percentage (e.g. 10.50). Can be left blank.", "10.00"],
        ["Effective Date", "Yes", "Date when the increment took effect (YYYY-MM-DD or DD/MM/YYYY).", "2024-04-01"],
    ]
    for r in instructions:
        ws_notes.append(r)

    for col_idx in range(1, 5):
        cell = ws_notes.cell(row=1, column=col_idx)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="left", vertical="center")

    for col_idx, w in {1: 20, 2: 12, 3: 56, 4: 20}.items():
        ws_notes.column_dimensions[openpyxl.utils.get_column_letter(col_idx)].width = w

    buffer = io.BytesIO()
    wb.save(buffer)
    buffer.seek(0)
    return buffer.getvalue()


def _read_spreadsheet_rows(file_bytes: bytes, filename: str) -> list[dict[str, object]]:
    """Parse Excel or CSV file into list of row dictionaries.
    If the Excel workbook contains multiple year sheets (e.g. FY24, FY25, FY26),
    each sheet is parsed with its year automatically assigned."""
    lower_name = filename.lower()
    raw_rows: list[dict[str, object]] = []

    if lower_name.endswith(".csv"):
        text_content = file_bytes.decode("utf-8-sig", errors="replace")
        reader = csv.reader(io.StringIO(text_content))
        header_row = next(reader, None)
        if not header_row:
            raise BadRequestError("The uploaded CSV file is empty.")

        norm_headers = [_normalize_header(h) for h in header_row]
        for row in reader:
            if not row or not any(str(c).strip() for c in row):
                continue
            row_dict: dict[str, object] = {}
            for idx, col in enumerate(row):
                if idx < len(norm_headers):
                    row_dict[norm_headers[idx]] = col.strip()
            raw_rows.append(row_dict)

    elif lower_name.endswith((".xlsx", ".xlsm")):
        try:
            wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True)
        except Exception as e:
            raise BadRequestError(f"Failed to parse Excel workbook: {e}")

        # Find sheets that represent financial years (e.g. "FY24", "FY25", "FY26", "FY 24")
        # Ignore sheets named "Instructions", "Readme", "Notes", etc.
        year_sheets = []
        for name in wb.sheetnames:
            clean_name = name.strip()
            # Match FY followed by 2 digits (e.g. FY24, FY25) or 4 digits (e.g. FY2025)
            match = re.search(r"FY\s*(\d{2,4})", clean_name, re.IGNORECASE)
            if match:
                yr_num = match.group(1)
                if len(yr_num) == 4:
                    normalized_year = f"FY{yr_num[-2:]}"
                else:
                    normalized_year = f"FY{yr_num}"
                year_sheets.append((wb[name], normalized_year))

        if year_sheets:
            # Multi-sheet workbook: iterate over each year tab
            for sheet, sheet_year in year_sheets:
                rows_iter = sheet.iter_rows(values_only=True)
                header_row = next(rows_iter, None)
                if not header_row:
                    continue

                norm_headers = [_normalize_header(h or "") for h in header_row]
                for row in rows_iter:
                    if not row or not any(c is not None and str(c).strip() != "" for c in row):
                        continue
                    row_dict = {}
                    for idx, val in enumerate(row):
                        if idx < len(norm_headers):
                            row_dict[norm_headers[idx]] = val
                    # If financial_year is not explicitly in row columns, use the sheet tab's year!
                    if not row_dict.get("financial_year"):
                        row_dict["financial_year"] = sheet_year
                    raw_rows.append(row_dict)
        else:
            # Single sheet (or default active sheet) where financial year might be in a column
            ws = wb.active
            rows_iter = ws.iter_rows(values_only=True)
            header_row = next(rows_iter, None)
            if not header_row:
                raise BadRequestError("The uploaded Excel workbook contains no header row.")

            norm_headers = [_normalize_header(h or "") for h in header_row]
            for row in rows_iter:
                if not row or not any(c is not None and str(c).strip() != "" for c in row):
                    continue
                row_dict = {}
                for idx, val in enumerate(row):
                    if idx < len(norm_headers):
                        row_dict[norm_headers[idx]] = val
                raw_rows.append(row_dict)
    else:
        raise BadRequestError("Unsupported file type. Please upload an .xlsx, .xlsm, or .csv file.")

    return raw_rows


def parse_and_validate_salary_import(
    file_bytes: bytes,
    filename: str,
    db: Session,
) -> SalaryImportPreviewResponse:
    """Parse and validate untrusted salary history workbook and generate a row-by-row preview."""
    if len(file_bytes) > MAX_FILE_SIZE_BYTES:
        raise BadRequestError(
            f"File size exceeds the 5MB maximum limit ({len(file_bytes) / 1024 / 1024:.2f}MB)."
        )

    raw_rows = _read_spreadsheet_rows(file_bytes, filename)
    if not raw_rows:
        raise BadRequestError("The uploaded spreadsheet contains no data rows.")
    if len(raw_rows) > MAX_ROW_COUNT:
        raise BadRequestError(f"File contains {len(raw_rows)} rows. Maximum allowed is {MAX_ROW_COUNT}.")

    # Pre-fetch employees for EID matching
    all_employees = db.scalars(select(Employee)).all()
    emp_by_eid = {e.eid.upper().strip(): e for e in all_employees}

    # Pre-fetch existing salary history records to distinguish creates vs updates
    existing_records = db.scalars(select(SalaryHistory)).all()
    existing_keys = {(r.employee_id, r.financial_year.upper().strip()) for r in existing_records}

    preview_rows: list[SalaryImportRow] = []
    valid_count = 0
    invalid_count = 0
    creates_count = 0
    updates_count = 0

    seen_in_batch: set[tuple[str, str]] = set()

    for idx, row in enumerate(raw_rows, start=2):
        row_errors: list[str] = []

        # 1. EID
        raw_eid = str(row.get("eid") or "").strip().upper()
        if not raw_eid:
            row_errors.append("Employee ID (EID) is required.")
            matched_emp = None
        else:
            matched_emp = emp_by_eid.get(raw_eid)
            if not matched_emp:
                row_errors.append(f"Employee with EID '{raw_eid}' not found in employee directory.")
            elif not matched_emp.is_active:
                row_errors.append(f"Employee '{raw_eid}' is inactive or marked as exited.")

        # 2. Financial Year
        raw_fy = str(row.get("financial_year") or "").strip().upper()
        if not raw_fy:
            row_errors.append("Financial Year is required (e.g. FY24, FY25, FY26).")
        elif not re.match(r"^FY\d{2}$", raw_fy):
            row_errors.append(f"Financial Year '{raw_fy}' must follow standard notation (e.g. FY24, FY25).")

        # Duplicate in file batch
        if raw_eid and raw_fy:
            batch_key = (raw_eid, raw_fy)
            if batch_key in seen_in_batch:
                row_errors.append(f"Duplicate entry in file for {raw_eid} in {raw_fy}.")
            seen_in_batch.add(batch_key)

        # 3. Salary Amount
        raw_salary = row.get("salary_amount")
        parsed_salary: Decimal | None = None
        if raw_salary is None or str(raw_salary).strip() == "":
            row_errors.append("Salary Amount is required.")
        else:
            try:
                # Remove commas, currency symbols, and whitespace
                cleaned_num = re.sub(r"[^\d.]", "", str(raw_salary).strip())
                parsed_salary = Decimal(cleaned_num).quantize(Decimal("0.01"))
                if parsed_salary < Decimal("0"):
                    row_errors.append("Salary Amount cannot be negative.")
            except (InvalidOperation, ValueError):
                row_errors.append(f"Invalid Salary Amount '{raw_salary}'. Must be a positive numeric value.")

        # 4. Increment %
        raw_inc = row.get("increment_percentage")
        parsed_inc: Decimal | None = None
        if raw_inc is not None and str(raw_inc).strip() != "":
            try:
                cleaned_inc = re.sub(r"[^\d.-]", "", str(raw_inc).strip())
                parsed_inc = Decimal(cleaned_inc).quantize(Decimal("0.01"))
                if parsed_inc < Decimal("-100.00") or parsed_inc > Decimal("500.00"):
                    row_errors.append("Increment percentage must be between -100.00% and 500.00%.")
            except (InvalidOperation, ValueError):
                row_errors.append(f"Invalid Increment % '{raw_inc}'. Must be a decimal number.")

        # 5. Effective Date
        raw_date = row.get("effective_date")
        parsed_date_str: str | None = None
        if raw_date is None or str(raw_date).strip() == "":
            row_errors.append("Effective Date is required.")
        else:
            try:
                p_date = _parse_date(raw_date)
                if p_date:
                    parsed_date_str = p_date.isoformat()
                else:
                    row_errors.append("Effective Date is required.")
            except ValueError as e:
                row_errors.append(str(e))

        # Action: create or update
        is_row_valid = len(row_errors) == 0
        if is_row_valid:
            valid_count += 1
            if matched_emp and (matched_emp.id, raw_fy) in existing_keys:
                action = "update"
                updates_count += 1
            else:
                action = "create"
                creates_count += 1
        else:
            invalid_count += 1
            action = "create"

        display_name = matched_emp.employee_name if matched_emp else str(row.get("employee_name") or "")

        preview_rows.append(
            SalaryImportRow(
                row_number=idx,
                eid=raw_eid,
                employee_name=display_name or None,
                financial_year=raw_fy,
                salary_amount=parsed_salary,
                increment_percentage=parsed_inc,
                effective_date=parsed_date_str,
                action=action,
                is_valid=is_row_valid,
                errors=row_errors,
            )
        )

    return SalaryImportPreviewResponse(
        filename=filename,
        total_rows=len(preview_rows),
        valid_rows=valid_count,
        invalid_rows=invalid_count,
        creates_count=creates_count,
        updates_count=updates_count,
        rows=preview_rows,
    )


def commit_salary_import(
    db: Session,
    rows: list[SalaryImportCommitItem],
    user_id: int,
) -> SalaryImportCommitResponse:
    """Commit verified salary history records transactionally with full audit logging."""
    if not rows:
        raise BadRequestError("No rows submitted for import.")
    if len(rows) > MAX_ROW_COUNT:
        raise BadRequestError(f"Row count exceeds maximum limit of {MAX_ROW_COUNT}.")

    all_employees = db.scalars(select(Employee)).all()
    emp_by_eid = {e.eid.upper().strip(): e for e in all_employees}

    inserted_count = 0
    updated_count = 0

    with db.begin_nested():
        for item in rows:
            clean_eid = item.eid.upper().strip()
            clean_fy = item.financial_year.upper().strip()
            emp = emp_by_eid.get(clean_eid)
            if not emp:
                continue

            eff_date = _parse_date(item.effective_date)
            if not eff_date:
                continue

            # Check if record already exists for (employee_id, financial_year)
            existing = db.scalar(
                select(SalaryHistory).where(
                    SalaryHistory.employee_id == emp.id,
                    SalaryHistory.financial_year == clean_fy,
                )
            )

            if existing:
                existing.salary_amount = item.salary_amount
                existing.increment_percentage = item.increment_percentage
                existing.effective_date = eff_date
                updated_count += 1
            else:
                new_rec = SalaryHistory(
                    employee_id=emp.id,
                    financial_year=clean_fy,
                    salary_amount=item.salary_amount,
                    increment_percentage=item.increment_percentage,
                    effective_date=eff_date,
                )
                db.add(new_rec)
                inserted_count += 1

        # Record audit log
        audit = AuditLog(
            user_id=user_id,
            action="salary_history.import",
            entity_type="salary_history",
            details={
                "total_rows": len(rows),
                "inserted_count": inserted_count,
                "updated_count": updated_count,
                "imported_at": datetime.now(UTC).isoformat(),
            },
        )
        db.add(audit)
        db.flush()
        audit_id = audit.id

    db.commit()

    return SalaryImportCommitResponse(
        status="ok",
        total_processed=len(rows),
        inserted_count=inserted_count,
        updated_count=updated_count,
        audit_log_id=audit_id,
        message=f"Successfully imported {len(rows)} salary records ({inserted_count} new, {updated_count} updated).",
    )
