import csv
import io
import re
from datetime import date, datetime

import openpyxl
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import BadRequestError
from app.db.models.audit_log import AuditLog
from app.db.models.employee import Employee
from app.db.models.user import User
from app.schemas.import_schema import (
    EmployeeRowPreview,
    ImportCommitResponse,
    ImportCommitRow,
    ImportPreviewResponse,
)

MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB
MAX_ROW_COUNT = 5000
HEADER_SCAN_ROWS = 10
TEMPLATE_PLACEHOLDER = "as per list"

# Column names are matched exactly, ignoring case, spaces and punctuation. Loose matching
# let "Manager name" overwrite the employee name. Columns not listed here are ignored.
HEADER_FIELDS = {
    "eid": "eid",
    "empid": "eid",
    "employeeid": "eid",
    "employeenumber": "eid",
    "name": "employee_name",
    "employeename": "employee_name",
    "joinedon": "joining_date",
    "joindate": "joining_date",
    "joiningdate": "joining_date",
    "dateofjoining": "joining_date",
    "resignedon": "resignation_date",
    "resignationdate": "resignation_date",
    "separationrequestedon": "resignation_date",
    "exiton": "exit_date",
    "exitdate": "exit_date",
    "exitdateasperdarwin": "exit_date",
    "manager": "manager",
    "managername": "manager",
    "manageremail": "manager_email",
    "manageremailid": "manager_email",
}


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

    # Try ISO substring e.g. 2026-04-01T00:00:00
    if len(val_str) >= 10 and re.match(r"^\d{4}-\d{2}-\d{2}", val_str):
        try:
            return datetime.strptime(val_str[:10], "%Y-%m-%d").date()
        except ValueError:
            pass

    raise ValueError(f"Invalid date format: '{val_str}'")


def _normalize_header(header: object) -> str | None:
    """Return the employee field a column heading stands for, or None if it is not used."""
    if header is None:
        return None
    return HEADER_FIELDS.get(re.sub(r"[^a-z0-9]", "", str(header).lower()))


def _find_header_row(rows: list[tuple[object, ...]]) -> int | None:
    """Index of the first row near the top that has both an EID and a name column."""
    for index, row in enumerate(rows[:HEADER_SCAN_ROWS]):
        fields = {_normalize_header(cell) for cell in row}
        if {"eid", "employee_name"} <= fields:
            return index
    return None


def _extract_records(rows: list[tuple[object, ...]]) -> list[tuple[int, dict[str, object]]]:
    """Turn sheet rows into (row number, field values) pairs, starting below the header."""
    header_index = _find_header_row(rows)
    if header_index is None:
        raise BadRequestError(
            "Could not find the column headings. The first "
            f"{HEADER_SCAN_ROWS} rows need an Employee ID and an Employee Name column."
        )

    columns: dict[str, int] = {}
    for position, heading in enumerate(rows[header_index]):
        field = _normalize_header(heading)
        if field is None:
            continue
        if field in columns:
            first = rows[header_index][columns[field]]
            raise BadRequestError(
                f"Columns '{first}' and '{heading}' hold the same information. Keep only one."
            )
        columns[field] = position

    records: list[tuple[int, dict[str, object]]] = []
    for row_number, row in enumerate(rows[header_index + 1 :], start=header_index + 2):
        values = {
            field: row[position] if position < len(row) and row[position] is not None else ""
            for field, position in columns.items()
        }
        # Skip blank rows, template hint rows and rows that only fill unused columns
        # (the Sheet1 template keeps its lists of allowed values below the header).
        texts = {str(value).strip().lower() for value in values.values()}
        if texts <= {"", TEMPLATE_PLACEHOLDER}:
            continue
        records.append((row_number, values))
    return records


def _read_workbook_rows(file_bytes: bytes) -> list[tuple[object, ...]]:
    """Rows of the sheet that holds the employee list, preferring the active sheet."""
    wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True, read_only=True)
    try:
        active = wb.active
        if active is None:
            raise BadRequestError("The Excel workbook contains no active sheets.")
        active_rows = list(active.iter_rows(values_only=True))
        if _find_header_row(active_rows) is not None:
            return active_rows

        matches: list[tuple[str, list[tuple[object, ...]]]] = []
        for sheet in wb.worksheets:
            if sheet.title == active.title or sheet.sheet_state != "visible":
                continue
            rows = list(sheet.iter_rows(values_only=True))
            if _find_header_row(rows) is not None:
                matches.append((sheet.title, rows))

        if len(matches) > 1:
            names = ", ".join(title for title, _ in matches)
            raise BadRequestError(
                f"More than one sheet has employee columns ({names}). "
                "Open the one to import, save the file and upload it again."
            )
        return matches[0][1] if matches else active_rows
    finally:
        wb.close()


def parse_and_validate_import(
    file_bytes: bytes,
    filename: str,
    db: Session,
) -> ImportPreviewResponse:
    if len(file_bytes) > MAX_FILE_SIZE_BYTES:
        raise BadRequestError("File exceeds the 5MB upload limit.")

    is_csv = filename.lower().endswith(".csv")
    is_xlsx = filename.lower().endswith((".xlsx", ".xlsm"))
    sheet_rows: list[tuple[object, ...]]

    if not (is_csv or is_xlsx):
        raise BadRequestError("Unsupported file type. Please upload a .xlsx or .csv file.")

    if is_csv:
        try:
            text = file_bytes.decode("utf-8-sig")
        except UnicodeDecodeError:
            try:
                text = file_bytes.decode("latin-1")
            except Exception as e:
                raise BadRequestError(f"Unable to decode CSV file: {e}") from e

        sheet_rows = [tuple(row) for row in csv.reader(io.StringIO(text))]
        if not sheet_rows:
            raise BadRequestError("The uploaded CSV file is empty.")
    else:
        try:
            sheet_rows = _read_workbook_rows(file_bytes)
        except BadRequestError:
            raise
        except Exception as e:
            raise BadRequestError(f"Unable to read Excel workbook: {e}") from e
        if not sheet_rows:
            raise BadRequestError("The uploaded Excel sheet is empty.")

    records = _extract_records(sheet_rows)

    if len(records) > MAX_ROW_COUNT:
        raise BadRequestError(
            f"File contains {len(records)} rows. Maximum allowed is {MAX_ROW_COUNT}."
        )

    # Pre-fetch existing EIDs to categorize creates vs updates
    existing_eids = set(db.scalars(select(Employee.eid)).all())

    preview_rows: list[EmployeeRowPreview] = []
    seen_file_eids = set()
    valid_count = 0
    invalid_count = 0
    creates_count = 0
    updates_count = 0

    for idx, row in records:
        eid_val = str(row.get("eid", "")).strip()
        name_val = str(row.get("employee_name", "")).strip()
        joining_val = row.get("joining_date")
        resignation_val = row.get("resignation_date")
        exit_val = row.get("exit_date")
        manager_val = str(row.get("manager", "")).strip() or None
        manager_email_val = str(row.get("manager_email", "")).strip() or None

        errors: list[str] = []

        if not eid_val:
            errors.append("EID is missing.")
        elif len(eid_val) > 50:
            errors.append("EID exceeds 50 characters.")
        elif eid_val in seen_file_eids:
            errors.append("Duplicate EID in this file.")
        else:
            seen_file_eids.add(eid_val)

        if not name_val:
            errors.append("Employee Name is missing.")
        elif len(name_val) > 100:
            errors.append("Employee Name exceeds 100 characters.")

        joining_str = None
        try:
            parsed_joining = _parse_date(joining_val)
            if not parsed_joining:
                errors.append("Joining Date is required.")
            else:
                joining_str = parsed_joining.isoformat()
        except ValueError as e:
            errors.append(str(e))

        resignation_str = None
        if resignation_val:
            try:
                parsed_res = _parse_date(resignation_val)
                resignation_str = parsed_res.isoformat() if parsed_res else None
            except ValueError as e:
                errors.append(f"Resignation Date: {e}")

        exit_str = None
        if exit_val:
            try:
                parsed_exit = _parse_date(exit_val)
                exit_str = parsed_exit.isoformat() if parsed_exit else None
            except ValueError as e:
                errors.append(f"Exit Date: {e}")

        is_valid = len(errors) == 0
        action = "update" if eid_val in existing_eids else "create"

        if is_valid:
            valid_count += 1
            if action == "create":
                creates_count += 1
            else:
                updates_count += 1
        else:
            invalid_count += 1

        preview_rows.append(
            EmployeeRowPreview(
                row_number=idx,
                eid=eid_val or f"Row {idx}",
                employee_name=name_val or "N/A",
                joining_date=joining_str,
                resignation_date=resignation_str,
                exit_date=exit_str,
                manager=manager_val,
                manager_email=manager_email_val,
                is_valid=is_valid,
                errors=errors,
                action=action,
            )
        )

    return ImportPreviewResponse(
        filename=filename,
        total_rows=len(preview_rows),
        valid_rows=valid_count,
        invalid_rows=invalid_count,
        creates_count=creates_count,
        updates_count=updates_count,
        rows=preview_rows,
    )


def commit_employee_import(
    db: Session,
    rows: list[ImportCommitRow],
    user_id: int | None,
) -> ImportCommitResponse:
    if not rows:
        raise BadRequestError("No valid employee rows provided for import.")

    # Cache users for manager lookup (match by username, full name, or email)
    all_users = db.execute(select(User.id, User.username, User.full_name, User.email)).all()
    user_by_name = {}
    user_by_email = {}
    for uid, u_name, f_name, u_email in all_users:
        if u_name:
            user_by_name[u_name.strip().lower()] = uid
        if f_name:
            user_by_name[f_name.strip().lower()] = uid
        if u_email:
            user_by_name[u_email.strip().lower()] = uid
            user_by_email[u_email.strip().lower()] = uid

    inserted_count = 0
    updated_count = 0

    # Execute inside a transaction
    with db.begin_nested():
        for row in rows:
            joining = _parse_date(row.joining_date)
            resignation = _parse_date(row.resignation_date) if row.resignation_date else None
            exit_d = _parse_date(row.exit_date) if row.exit_date else None

            manager_name = row.manager.strip() if row.manager else None
            manager_email = row.manager_email.strip() if row.manager_email else None

            # Email identifies one person, so try it before the name.
            manager_id = None
            if manager_email:
                manager_id = user_by_email.get(manager_email.lower())
            if manager_id is None and manager_name:
                manager_id = user_by_name.get(manager_name.lower())

            raw_mgr = manager_name or manager_email
            is_active = exit_d is None

            existing = db.scalar(select(Employee).where(Employee.eid == row.eid))
            if existing:
                existing.employee_name = row.employee_name
                existing.joining_date = joining
                existing.resignation_date = resignation
                existing.exit_date = exit_d
                if raw_mgr:
                    existing.raw_manager_name = raw_mgr
                if manager_id is not None:
                    existing.manager_id = manager_id
                existing.is_active = is_active
                updated_count += 1
            else:
                new_emp = Employee(
                    eid=row.eid,
                    employee_name=row.employee_name,
                    joining_date=joining,
                    resignation_date=resignation,
                    exit_date=exit_d,
                    manager_id=manager_id,
                    raw_manager_name=raw_mgr,
                    is_active=is_active,
                )
                db.add(new_emp)
                inserted_count += 1

        # Create tamper-evident audit record
        audit = AuditLog(
            user_id=user_id,
            action="IMPORT_EMPLOYEES",
            entity_type="employees",
            entity_id=0,
            details={
                "total_rows": len(rows),
                "inserted": inserted_count,
                "updated": updated_count,
            },
        )
        db.add(audit)
        db.flush()
        audit_id = audit.id

    db.commit()

    return ImportCommitResponse(
        status="ok",
        total_processed=len(rows),
        inserted_count=inserted_count,
        updated_count=updated_count,
        audit_log_id=audit_id,
        message=(
            f"Successfully imported {len(rows)} employee records "
            f"({inserted_count} created, {updated_count} updated)."
        ),
    )
