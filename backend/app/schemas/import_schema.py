from pydantic import BaseModel, Field


class EmployeeRowPreview(BaseModel):
    row_number: int
    eid: str
    employee_name: str
    joining_date: str | None = None
    resignation_date: str | None = None
    exit_date: str | None = None
    manager: str | None = None
    manager_email: str | None = None
    is_valid: bool = True
    errors: list[str] = Field(default_factory=list)
    action: str = "create"  # "create" | "update"


class ImportPreviewResponse(BaseModel):
    filename: str
    total_rows: int
    valid_rows: int
    invalid_rows: int
    creates_count: int
    updates_count: int
    rows: list[EmployeeRowPreview]


class ImportCommitRow(BaseModel):
    eid: str = Field(min_length=1, max_length=50)
    employee_name: str = Field(min_length=1, max_length=100)
    joining_date: str
    resignation_date: str | None = None
    exit_date: str | None = None
    manager: str | None = None
    manager_email: str | None = None


class ImportCommitRequest(BaseModel):
    rows: list[ImportCommitRow]


class ImportCommitResponse(BaseModel):
    status: str
    total_processed: int
    inserted_count: int
    updated_count: int
    audit_log_id: int
    message: str
