"""Application settings, loaded from environment variables (and an untracked .env)."""

from functools import lru_cache
from pathlib import Path
from typing import Literal, Self
from urllib.parse import urlparse
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL

REPO_ROOT = Path(__file__).resolve().parents[3]

AppEnv = Literal["development", "test", "staging", "production"]
LogLevel = Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=REPO_ROOT / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: AppEnv = "development"
    app_name: str = "Variable Pay Portal"
    google_sso_enabled: bool = False
    google_client_id: str = ""
    google_client_secret: SecretStr = SecretStr("")
    google_workspace_domain: str = ""
    microsoft_sso_enabled: bool = False
    microsoft_client_id: str = ""
    microsoft_client_secret: SecretStr = SecretStr("")
    microsoft_tenant_id: str = ""
    sso_callback_origin: str = ""
    sso_local_mock: bool = False
    api_prefix: str = "/api/v1"
    # Database connection parts; the URL is assembled (and escaped) in `database_url`.
    db_user: str | None = None
    # SecretStr keeps the DB password out of repr()/logs.
    db_password: SecretStr | None = None
    db_host: str = "localhost"
    db_port: int = Field(default=5432, ge=1, le=65535)
    db_name: str | None = None
    # Comma-separated list of exact origins, e.g. "http://localhost:5173".
    allowed_origins: str = ""
    log_level: LogLevel = "INFO"
    # Business calendar: "today" for quarter and grading-window rules is the date in this zone.
    business_timezone: str = "Asia/Kolkata"
    # Apply Alembic migrations on startup. Unset = on in development only; setting it to true
    # in staging/production is rejected (schema changes there are deliberate deployment steps).
    auto_migrate_on_startup: bool | None = None
    # Sessions (proposed defaults, pending confirmation in docs/OPEN_QUESTIONS.md).
    session_idle_minutes: int = Field(default=30, ge=1, le=24 * 60)
    session_absolute_hours: int = Field(default=8, ge=1, le=7 * 24)
    activation_token_hours: int = Field(default=72, ge=1, le=14 * 24)
    # Login throttling: failures counted inside the window before further attempts are refused.
    login_failure_window_minutes: int = Field(default=15, ge=1, le=24 * 60)
    login_max_failures_per_user: int = Field(default=5, ge=1, le=100)
    login_max_failures_per_ip: int = Field(default=20, ge=1, le=1000)
    # Seed Admin (Optional: automatically created on startup if no Admin exists).
    seed_admin_username: str | None = None
    seed_admin_email: str | None = None
    seed_admin_password: SecretStr | None = None
    seed_admin_name: str = "System Administrator"

    # SMTP / Email Configuration (Disabled by default during development)
    smtp_enabled: bool = False
    smtp_host: str = "smtp.example.com"
    smtp_port: int = Field(default=587, ge=1, le=65535)
    smtp_user: str = ""
    smtp_password: SecretStr | None = None
    smtp_from_email: str = "noreply@variablepay.example.com"
    smtp_tls: bool = True
    frontend_base_url: str = "http://localhost:5173/variable-pay"
    # Frontend and API on different sites (e.g. Cloudflare Pages + ngrok): the session cookie
    # must be SameSite=None; Secure to be sent on cross-site fetches.
    cookie_cross_site: bool = False

    @field_validator("business_timezone")
    @classmethod
    def _validate_business_timezone(cls, value: str) -> str:
        try:
            ZoneInfo(value)
        except (ZoneInfoNotFoundError, ValueError) as exc:
            raise ValueError("BUSINESS_TIMEZONE must be a valid IANA time zone name") from exc
        return value

    @field_validator("api_prefix")
    @classmethod
    def _validate_api_prefix(cls, value: str) -> str:
        if not value.startswith("/") or (len(value) > 1 and value.endswith("/")):
            raise ValueError("API_PREFIX must start with '/' and must not end with '/'")
        return value

    @field_validator("allowed_origins")
    @classmethod
    def _validate_allowed_origins(cls, value: str) -> str:
        origins = []
        for raw in value.split(","):
            origin = raw.strip().rstrip("/")
            if not origin:
                continue
            parsed = urlparse(origin)
            if parsed.scheme not in {"http", "https"} or not parsed.netloc or parsed.path:
                raise ValueError(
                    "ALLOWED_ORIGINS must be exact origins such as https://host[:port]; "
                    "wildcards and paths are not allowed"
                )
            origins.append(origin)
        return ",".join(origins)

    @model_validator(mode="after")
    def _validate_deployed_environments(self) -> Self:
        if self.app_env in {"staging", "production"} and self.database_url is None:
            raise ValueError(
                "DB_USER, DB_PASSWORD and DB_NAME are required in staging and production"
            )
        if self.auto_migrate_on_startup and self.app_env not in {"development", "test"}:
            raise ValueError("AUTO_MIGRATE_ON_STARTUP is only allowed in development")
        if self.app_env == "production" and any(
            not origin.startswith("https://") for origin in self.cors_origins
        ):
            raise ValueError("ALLOWED_ORIGINS must use https in production")
        if self.smtp_enabled:
            if bool(self.smtp_user) != bool(self.smtp_password):
                raise ValueError("SMTP_USER and SMTP_PASSWORD must be configured together")
            if self.smtp_user and not self.smtp_tls:
                raise ValueError("SMTP_TLS is required when using SMTP credentials")
        return self

    @property
    def database_url(self) -> SecretStr | None:
        """SQLAlchemy URL built from DB_* settings, or None if they are not all set."""
        if not (self.db_user and self.db_password and self.db_name):
            return None
        url = URL.create(
            "postgresql+psycopg",
            username=self.db_user,
            password=self.db_password.get_secret_value(),
            host=self.db_host,
            port=self.db_port,
            database=self.db_name,
        )
        # URL.create escapes special characters in the password.
        return SecretStr(url.render_as_string(hide_password=False))

    @property
    def auto_migrate_enabled(self) -> bool:
        if self.app_env not in {"development", "test"}:
            return False
        if self.auto_migrate_on_startup is None:
            return self.app_env == "development"
        return self.auto_migrate_on_startup

    @property
    def cors_origins(self) -> list[str]:
        return [origin for origin in self.allowed_origins.split(",") if origin]

    @property
    def cookie_secure(self) -> bool:
        """Session cookies are Secure everywhere except local development and tests."""
        return self.cookie_cross_site or self.app_env not in {"development", "test"}

    @property
    def cookie_samesite(self) -> Literal["lax", "none"]:
        return "none" if self.cookie_cross_site else "lax"

    @property
    def session_cookie_name(self) -> str:
        # The __Host- prefix makes browsers require Secure, Path=/ and no Domain.
        return "__Host-vp_session" if self.cookie_secure else "vp_session"

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
