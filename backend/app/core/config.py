"""Application settings, loaded from environment variables (and an untracked .env)."""

from functools import lru_cache
from pathlib import Path
from typing import Literal, Self
from urllib.parse import urlparse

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
    # Apply Alembic migrations on startup. Unset = on in development only; setting it to true
    # in staging/production is rejected (schema changes there are deliberate deployment steps).
    auto_migrate_on_startup: bool | None = None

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
    def is_production(self) -> bool:
        return self.app_env == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
