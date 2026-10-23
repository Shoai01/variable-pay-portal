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


def _normalize_header(header: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9]", "", str(header).lower())
    if "eid" in cleaned or "empid" in cleaned or "employeenumber" in cleaned:
        return "eid"
    if "name" in cleaned:
        return "employee_name"
    if "join" in cleaned:
        return "joining_date"
    if "resign" in cleaned:
        return "resignation_date"
    if "exit" in cleaned:
        return "exit_date"
    if "manager" in cleaned:
        return "manager"
    return cleaned


def parse_and_validate_import(
    file_bytes: bytes,
    filename: str,
    db: Session,
) -> ImportPreviewResponse:
    if len(file_bytes) > MAX_FILE_SIZE_BYTES:
        raise BadRequestError("File exceeds the 5MB upload limit.")

    raw_rows: list[dict[str, object]] = []
    is_csv = filename.lower().endswith(".csv")
    is_xlsx = filename.lower().endswith((".xlsx", ".xlsm"))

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

        reader = csv.reader(io.StringIO(text))
        rows_list = list(reader)
        if not rows_list:
            raise BadRequestError("The uploaded CSV file is empty.")

        headers = [_normalize_header(h) for h in rows_list[0]]
        for row in rows_list[1:]:
            if not any(cell.strip() for cell in row):
                continue  # skip completely blank rows
            row_dict = {
                headers[i]: row[i].strip() if i < len(row) else "" for i in range(len(headers))
            }
            raw_rows.append(row_dict)

    elif is_xlsx:
        try:
            wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True, read_only=True)
            sheet = wb.active
            if sheet is None:
                raise BadRequestError("The Excel workbook contains no active sheets.")
            excel_rows = list(sheet.iter_rows(values_only=True))
            if not excel_rows:
                raise BadRequestError("The uploaded Excel sheet is empty.")

            headers = [_normalize_header(h) for h in excel_rows[0] if h is not None]
            for row in excel_rows[1:]:
                if not any(cell is not None for cell in row):
                    continue
                row_dict = {
                    headers[i]: row[i] if i < len(row) and row[i] is not None else ""
                    for i in range(len(headers))
                }
                raw_rows.append(row_dict)
            wb.close()
        except Exception as e:
            if isinstance(e, BadRequestError):
                raise
            raise BadRequestError(f"Unable to read Excel workbook: {e}") from e

    if len(raw_rows) > MAX_ROW_COUNT:
        raise BadRequestError(
            f"File contains {len(raw_rows)} rows. Maximum allowed is {MAX_ROW_COUNT}."
        )

    # Pre-fetch existing EIDs to categorize creates vs updates
    existing_eids = set(db.scalars(select(Employee.eid)).all())

    preview_rows: list[EmployeeRowPreview] = []
    seen_file_eids = set()
    valid_count = 0
    invalid_count = 0
    creates_count = 0
    updates_count = 0

    for idx, row in enumerate(raw_rows, start=2):  # row 1 is header
        eid_val = str(row.get("eid", "")).strip()
        name_val = str(row.get("employee_name", "")).strip()
        joining_val = row.get("joining_date")
        resignation_val = row.get("resignation_date")
        exit_val = row.get("exit_date")
        manager_val = str(row.get("manager", "")).strip() or None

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
    for uid, u_name, f_name, u_email in all_users:
        if u_name:
            user_by_name[u_name.strip().lower()] = uid
        if f_name:
            user_by_name[f_name.strip().lower()] = uid
        if u_email:
            user_by_name[u_email.strip().lower()] = uid

    inserted_count = 0
    updated_count = 0

    # Execute inside a transaction
    with db.begin_nested():
        for row in rows:
            joining = _parse_date(row.joining_date)
            resignation = _parse_date(row.resignation_date) if row.resignation_date else None
            exit_d = _parse_date(row.exit_date) if row.exit_date else None

            manager_id = None
            if row.manager:
                manager_key = row.manager.strip().lower()
                manager_id = user_by_name.get(manager_key)

            raw_mgr = row.manager.strip() if row.manager else None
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
