import csv
import io
import re
import secrets
import string
from datetime import UTC, datetime, timedelta

import openpyxl
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import BadRequestError
from app.core.security import generate_token, hash_password, hash_token
from app.db.models.audit_log import AuditLog
from app.db.models.auth import AuthSession, UserActionToken, UserCredential
from app.db.models.employee import Employee
from app.db.models.user import User
from app.schemas.manager_import import (
    ManagerCommitResponse,
    ManagerImportPreviewResponse,
    ManagerImportRow,
    ManagerProvisionedItem,
)

MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB
MAX_ROW_COUNT = 5000
EMAIL_REGEX = re.compile(r"^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$")


def generate_temporary_password(length: int = 12) -> str:
    """Generate a strong random temporary password."""
    upper = secrets.choice(string.ascii_uppercase)
    lower = secrets.choice(string.ascii_lowercase)
    digit = secrets.choice(string.digits)
    symbol = secrets.choice("!@#$%&*")
    chars = string.ascii_letters + string.digits + "!@#$%&*"
    rest = [secrets.choice(chars) for _ in range(max(4, length) - 4)]
    combined = [upper, lower, digit, symbol] + rest
    secrets.SystemRandom().shuffle(combined)
    return "".join(combined)


def _normalize_header(header: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9]", "", str(header).lower())
    if "assign" in cleaned or "report" in cleaned or "direct" in cleaned:
        return "assigned_eids"
    if "eid" in cleaned or "empid" in cleaned or "managerid" in cleaned:
        return "eid"
    if "user" in cleaned or "login" in cleaned:
        return "username"
    if "mail" in cleaned:
        return "email"
    if "name" in cleaned or "manager" in cleaned:
        return "full_name"
    return cleaned


def _parse_assigned_eids(val: object) -> list[str]:
    if not val:
        return []
    raw = str(val).strip()
    if not raw:
        return []
    # Split by comma, semicolon, space or pipe
    tokens = re.split(r"[,;\s|]+", raw)
    return [t.strip().upper() for t in tokens if t.strip()]


def link_unassigned_employees_for_manager(
    db: Session, manager: User, exclude_employee_ids: set[int] | None = None
) -> int:
    """Find unassigned employees whose raw_manager_name matches this manager's
    full name, username, or email, and link them to this manager."""
    if manager.role != "Manager":
        return 0

    candidates = [
        val.strip().lower()
        for val in (manager.full_name, manager.username, manager.email)
        if val and val.strip()
    ]
    if not candidates:
        return 0

    query = select(Employee).where(
        Employee.manager_id.is_(None),
        Employee.raw_manager_name.isnot(None),
        func.lower(Employee.raw_manager_name).in_(candidates),
    )
    if exclude_employee_ids:
        query = query.where(Employee.id.not_in(exclude_employee_ids))

    unlinked = db.scalars(query).all()
    for emp in unlinked:
        emp.manager_id = manager.id

    return len(unlinked)


def generate_manager_template_bytes() -> bytes:
    """Generate a downloadable sample Excel template for bulk manager provisioning."""
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Manager Template"

    headers = [
        "Full Name",
        "Email",
        "Username (Optional)",
    ]
    ws.append(headers)

    sample_rows = [
        ["Jane Smith", "jane.smith@acme.com", "jsmith"],
        ["Robert Fox", "robert.fox@acme.com", "rfox"],
        ["Alicia Vance", "alicia.vance@acme.com", ""],
    ]
    for row in sample_rows:
        ws.append(row)

    # Style header row
    header_font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
    header_fill = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
    header_alignment = Alignment(horizontal="center", vertical="center")

    thin_border = Border(
        left=Side(style="thin", color="CBD5E1"),
        right=Side(style="thin", color="CBD5E1"),
        top=Side(style="thin", color="CBD5E1"),
        bottom=Side(style="thin", color="CBD5E1"),
    )

    for col_idx in range(1, len(headers) + 1):
        cell = ws.cell(row=1, column=col_idx)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = header_alignment
        cell.border = thin_border

    # Format data rows
    data_font = Font(name="Calibri", size=10)
    for row_idx in range(2, len(sample_rows) + 2):
        for col_idx in range(1, len(headers) + 1):
            cell = ws.cell(row=row_idx, column=col_idx)
            cell.font = data_font
            cell.border = thin_border

    # Adjust column widths
    column_widths = [26, 34, 24]
    for i, width in enumerate(column_widths, start=1):
        col_letter = openpyxl.utils.get_column_letter(i)
        ws.column_dimensions[col_letter].width = width

    ws.row_dimensions[1].height = 26

    output = io.BytesIO()
    wb.save(output)
    return output.getvalue()


def parse_and_validate_manager_import(
    file_bytes: bytes,
    filename: str,
    db: Session,
) -> ManagerImportPreviewResponse:
    """Parse and validate an uploaded manager spreadsheet (.xlsx, .csv)."""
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
        header_row = None
        for row in reader:
            if not row or not any(c.strip() for c in row):
                continue
            if header_row is None:
                header_row = [_normalize_header(c) for c in row]
                continue
            row_dict = {
                header_row[i]: row[i].strip() if i < len(row) else ""
                for i in range(len(header_row))
            }
            raw_rows.append(row_dict)
    else:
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

    # Pre-fetch existing users to categorize creations vs updates
    existing_users = db.execute(select(User.id, User.email, User.username, User.role)).all()
    user_by_email: dict[str, tuple[int, str, str]] = {}
    user_by_username: dict[str, tuple[int, str, str]] = {}
    for uid, u_email, u_name, u_role in existing_users:
        if u_email:
            user_by_email[u_email.strip().lower()] = (uid, u_name, u_role)
        if u_name:
            user_by_username[u_name.strip().lower()] = (uid, u_email, u_role)

    preview_rows: list[ManagerImportRow] = []
    seen_file_emails = set()
    seen_file_usernames = set()
    valid_count = 0
    invalid_count = 0
    new_managers_count = 0
    existing_managers_count = 0

    for idx, row in enumerate(raw_rows, start=2):
        full_name_val = str(row.get("full_name", "")).strip()
        email_val = str(row.get("email", "")).strip().lower()
        username_val = str(row.get("username", "")).strip().lower() or None
        eid_val = str(row.get("eid", "")).strip() or None
        assigned_eids = _parse_assigned_eids(row.get("assigned_eids"))

        errors: list[str] = []

        if not full_name_val:
            errors.append("Manager full name is missing.")
        elif len(full_name_val) > 100:
            errors.append("Full name exceeds 100 characters.")

        if not email_val:
            errors.append("Email is missing.")
        elif len(email_val) > 100:
            errors.append("Email exceeds 100 characters.")
        elif not EMAIL_REGEX.match(email_val):
            errors.append(f"Invalid email syntax: '{email_val}'.")
        elif email_val in seen_file_emails:
            errors.append("Duplicate email within this upload file.")
        else:
            seen_file_emails.add(email_val)

        if username_val:
            if len(username_val) > 50:
                errors.append("Username exceeds 50 characters.")
            elif username_val in seen_file_usernames:
                errors.append("Duplicate username within this upload file.")
            else:
                seen_file_usernames.add(username_val)

        action = "CREATE"
        if not errors and email_val:
            if email_val in user_by_email:
                existing_id, existing_username, existing_role = user_by_email[email_val]
                if existing_role != "Manager":
                    errors.append(f"Email is already registered with role '{existing_role}'.")
                else:
                    action = "UPDATE"
                    existing_managers_count += 1
            else:
                # Check if username collides with an existing account with different email
                if username_val and username_val in user_by_username:
                    errors.append(f"Username '{username_val}' is already taken by another account.")
                else:
                    new_managers_count += 1

        is_valid = len(errors) == 0
        if is_valid:
            valid_count += 1
        else:
            invalid_count += 1

        preview_rows.append(
            ManagerImportRow(
                row_number=idx,
                full_name=full_name_val,
                email=email_val,
                username=username_val,
                eid=eid_val,
                assigned_eids=assigned_eids,
                is_valid=is_valid,
                errors=errors,
                action=action,
            )
        )

    return ManagerImportPreviewResponse(
        filename=filename,
        total_rows=len(preview_rows),
        valid_rows=valid_count,
        error_rows=invalid_count,
        new_managers_count=new_managers_count,
        existing_managers_count=existing_managers_count,
        rows=preview_rows,
    )


def _derive_unique_username(db: Session, base_hint: str, seen_usernames: set[str]) -> str:
    """Generate a unique alphanumeric username."""
    cleaned = re.sub(r"[^a-zA-Z0-9_.]", "", base_hint.lower())
    if not cleaned:
        cleaned = "manager"
    candidate = cleaned[:40]

    counter = 1
    test_username = candidate
    while (
        test_username in seen_usernames
        or db.scalar(select(User.id).where(User.username == test_username)) is not None
    ):
        counter += 1
        suffix = f"_{counter}"
        test_username = f"{candidate[: 50 - len(suffix)]}{suffix}"

    seen_usernames.add(test_username)
    return test_username


def commit_manager_import(
    db: Session,
    rows: list[ManagerImportRow],
    actor_id: int | None,
    settings: Settings,
) -> ManagerCommitResponse:
    """Commit manager onboarding rows to database and generate credential tokens."""
    if not rows:
        raise BadRequestError("No manager rows provided for commit.")

    valid_rows = [r for r in rows if r.is_valid]
    if not valid_rows:
        raise BadRequestError("None of the submitted manager rows are valid.")

    created_count = 0
    updated_count = 0
    linked_employees_total = 0
    provisioned_managers: list[ManagerProvisionedItem] = []
    seen_in_batch_usernames: set[str] = set()

    now = datetime.now(UTC)
    expiry = now + timedelta(days=7)

    with db.begin_nested():
        for row in valid_rows:
            email_clean = row.email.strip().lower()
            existing_user = db.scalar(select(User).where(User.email == email_clean))

            temporary_password = generate_temporary_password(12)
            raw_action_token = generate_token(32)
            token_hash = hash_token(raw_action_token)

            action_taken = "Account Created"

            if existing_user:
                # Update manager profile and issue new temporary credentials
                existing_user.full_name = row.full_name.strip()
                existing_user.is_active = True
                user = existing_user

                cred = db.scalar(select(UserCredential).where(UserCredential.user_id == user.id))
                if cred:
                    cred.password_hash = hash_password(temporary_password)
                    cred.password_changed_at = now
                else:
                    db.add(
                        UserCredential(
                            user_id=user.id,
                            password_hash=hash_password(temporary_password),
                            password_changed_at=now,
                        )
                    )

                # Revoke active sessions
                db.query(AuthSession).filter(
                    AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None)
                ).update({"revoked_at": now, "revoked_reason": "credentials_reissued"})

                action_taken = "Credentials Re-issued"
                updated_count += 1
            else:
                # Determine username
                if row.username:
                    chosen_username = row.username.strip().lower()
                    seen_in_batch_usernames.add(chosen_username)
                else:
                    email_prefix = email_clean.split("@")[0]
                    chosen_username = _derive_unique_username(
                        db, email_prefix, seen_in_batch_usernames
                    )

                user = User(
                    username=chosen_username,
                    full_name=row.full_name.strip(),
                    email=email_clean,
                    role="Manager",
                    is_active=True,
                )
                db.add(user)
                db.flush()

                db.add(
                    UserCredential(
                        user_id=user.id,
                        password_hash=hash_password(temporary_password),
                        password_changed_at=now,
                    )
                )
                created_count += 1

            # Create one-time expiring activation token
            db.add(
                UserActionToken(
                    user_id=user.id,
                    purpose="activation",
                    token_hash=token_hash,
                    expires_at=expiry,
                    used_at=None,
                    created_by_user_id=actor_id,
                    created_at=now,
                )
            )

            # Link employees if assigned EIDs provided in file
            linked_count = 0
            already_linked_ids: set[int] = set()
            if row.assigned_eids:
                clean_eids = [eid.strip().upper() for eid in row.assigned_eids if eid.strip()]
                if clean_eids:
                    employees = db.scalars(
                        select(Employee).where(func.upper(Employee.eid).in_(clean_eids))
                    ).all()
                    for emp in employees:
                        emp.manager_id = user.id
                        already_linked_ids.add(emp.id)
                        linked_count += 1

            # Automatically link unassigned employees whose raw_manager_name matches
            retroactive_matches = link_unassigned_employees_for_manager(
                db, user, exclude_employee_ids=already_linked_ids
            )
            linked_count += retroactive_matches
            linked_employees_total += linked_count

            # Build activation link
            base_url = settings.frontend_base_url.rstrip("/")
            activation_link = f"{base_url}/reset-password?token={raw_action_token}"

            provisioned_managers.append(
                ManagerProvisionedItem(
                    id=user.id,
                    full_name=user.full_name,
                    email=user.email,
                    username=user.username,
                    temporary_password=temporary_password,
                    activation_link=activation_link,
                    linked_employees_count=linked_count,
                    action_taken=action_taken,
                )
            )

        # Audit log entry
        audit = AuditLog(
            user_id=actor_id,
            action="BULK_IMPORT_MANAGERS",
            entity_type="users",
            entity_id=0,
            details={
                "total_processed": len(valid_rows),
                "created_count": created_count,
                "updated_count": updated_count,
                "linked_employees_total": linked_employees_total,
                "smtp_dispatched": False,
            },
        )
        db.add(audit)

    db.commit()

    return ManagerCommitResponse(
        total_processed=len(valid_rows),
        created_count=created_count,
        updated_count=updated_count,
        linked_employees_total=linked_employees_total,
        managers=provisioned_managers,
        smtp_dispatched=False,
        message=(
            f"Successfully provisioned {len(valid_rows)} managers ({created_count} created, "
            f"{updated_count} updated) and linked {linked_employees_total} employee records."
        ),
    )


def generate_credentials_workbook_bytes(
    managers: list[ManagerProvisionedItem],
) -> bytes:
    """Generate a styled Excel workbook (.xlsx) containing manager credentials."""
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Manager Credentials"

    headers = [
        "Full Name",
        "Email",
        "Username",
        "Temporary Password",
        "Activation Link",
        "Assigned Reports",
        "Action Taken",
        "Provisioned Date (UTC)",
    ]
    ws.append(headers)

    now_str = datetime.now(UTC).strftime("%Y-%m-%d %H:%M:%S UTC")

    for mgr in managers:
        ws.append(
            [
                mgr.full_name,
                mgr.email,
                mgr.username,
                mgr.temporary_password,
                mgr.activation_link,
                mgr.linked_employees_count,
                mgr.action_taken,
                now_str,
            ]
        )

    # Styles
    header_font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
    header_fill = PatternFill(start_color="0F172A", end_color="0F172A", fill_type="solid")
    header_alignment = Alignment(horizontal="center", vertical="center")

    thin_border = Border(
        left=Side(style="thin", color="CBD5E1"),
        right=Side(style="thin", color="CBD5E1"),
        top=Side(style="thin", color="CBD5E1"),
        bottom=Side(style="thin", color="CBD5E1"),
    )

    for col_idx in range(1, len(headers) + 1):
        cell = ws.cell(row=1, column=col_idx)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = header_alignment
        cell.border = thin_border

    zebra_fill = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")
    data_font = Font(name="Calibri", size=10)
    mono_font = Font(name="Consolas", size=10)

    for row_idx in range(2, len(managers) + 2):
        is_even = row_idx % 2 == 0
        for col_idx in range(1, len(headers) + 1):
            cell = ws.cell(row=row_idx, column=col_idx)
            cell.border = thin_border
            if is_even:
                cell.fill = zebra_fill

            # Format passwords and links in monospace
            if col_idx in (4, 5):
                cell.font = mono_font
            else:
                cell.font = data_font

            if col_idx == 6:
                cell.alignment = Alignment(horizontal="center")

    # Column widths
    column_widths = [24, 30, 18, 22, 54, 18, 22, 24]
    for i, width in enumerate(column_widths, start=1):
        col_letter = openpyxl.utils.get_column_letter(i)
        ws.column_dimensions[col_letter].width = width

    ws.row_dimensions[1].height = 26

    output = io.BytesIO()
    wb.save(output)
    return output.getvalue()
