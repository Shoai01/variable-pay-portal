from pydantic import BaseModel, ConfigDict, Field


class ManagerImportRow(BaseModel):
    row_number: int
    full_name: str
    email: str
    username: str | None = None
    eid: str | None = None
    assigned_eids: list[str] = Field(default_factory=list)
    is_valid: bool = True
    errors: list[str] = Field(default_factory=list)
    action: str = "CREATE"  # "CREATE" | "UPDATE" | "SKIP"


class ManagerImportPreviewResponse(BaseModel):
    filename: str
    total_rows: int
    valid_rows: int
    error_rows: int
    new_managers_count: int
    existing_managers_count: int
    rows: list[ManagerImportRow]


class ManagerCommitRequest(BaseModel):
    rows: list[ManagerImportRow]


class ManagerProvisionedItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: str
    username: str
    temporary_password: str
    activation_link: str
    linked_employees_count: int
    action_taken: str


class ManagerCommitResponse(BaseModel):
    total_processed: int
    created_count: int
    updated_count: int
    linked_employees_total: int
    managers: list[ManagerProvisionedItem]
    smtp_dispatched: bool
    message: str


class ExportCredentialsRequest(BaseModel):
    managers: list[ManagerProvisionedItem]
