from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class GradingAlertItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    quarter_id: int
    financial_year: str
    quarter: str
    grading_start_date: date
    grading_end_date: date
    window_status: str = "Open"  # "Open" | "Scheduled"
    days_remaining: int
    is_urgent: bool = Field(
        ...,
        description="True if the open window closes in 5 days or fewer and grades are pending",
    )
    pending_count: int
    message: str
    action_url: str = "/grading"


class PendingManagerItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    manager_id: int
    manager_name: str
    manager_email: str
    total_assigned: int
    submitted_count: int
    pending_count: int
    last_reminded_at: datetime | None = None


class SendReminderRequest(BaseModel):
    quarter_id: int | None = Field(
        default=None,
        gt=0,
        description="Target quarter ID. Defaults to current active quarter.",
    )
    manager_id: int | None = Field(
        default=None,
        gt=0,
        description="Specific manager ID to remind. If null, reminds all pending managers.",
    )
    request_id: UUID | None = Field(default=None, description="Reuse this ID for a request retry.")


class SendReminderResponse(BaseModel):
    reminders_sent: int
    quarter_label: str
    recipients: list[str]
    recipient_ids: list[int]
    email_enabled: bool
    emails_accepted: int
    emails_failed: int
    message: str
