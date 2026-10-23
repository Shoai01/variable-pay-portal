from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=50)
    password: str = Field(default="")


class UserSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    full_name: str
    email: str
    role: str


class SessionResponse(BaseModel):
    user: UserSummary
    csrf_token: str
    idle_expires_at: datetime
    absolute_expires_at: datetime
    permissions: list[str] = Field(default_factory=list)


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class ResetPasswordResponse(BaseModel):
    status: str = "ok"
    message: str = "Password successfully set. You can now log in with your new password."
