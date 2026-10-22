from collections.abc import Callable

import pytest
from pydantic import ValidationError

from app.core.config import Settings


def test_defaults_are_safe(settings_factory: Callable[..., Settings]) -> None:
    settings = settings_factory()
    assert settings.app_env == "test"
    assert settings.api_prefix == "/api/v1"
    assert settings.cors_origins == []
    assert settings.database_url is None


def test_origins_are_split_and_normalised(settings_factory: Callable[..., Settings]) -> None:
    settings = settings_factory(allowed_origins="http://localhost:5173/, https://pay.example.com")
    assert settings.cors_origins == ["http://localhost:5173", "https://pay.example.com"]


@pytest.mark.parametrize(
    "origin", ["*", "localhost:5173", "http://a.example.com/path", "ftp://x.com"]
)
def test_invalid_origins_are_rejected(
    settings_factory: Callable[..., Settings], origin: str
) -> None:
    with pytest.raises(ValidationError):
        settings_factory(allowed_origins=origin)


@pytest.mark.parametrize("prefix", ["api", "/api/", ""])
def test_invalid_api_prefix_is_rejected(
    settings_factory: Callable[..., Settings], prefix: str
) -> None:
    with pytest.raises(ValidationError):
        settings_factory(api_prefix=prefix)


DB = {"db_user": "app_user", "db_password": "hunter2", "db_name": "variable_pay"}


def test_database_url_is_built_from_db_parts(settings_factory: Callable[..., Settings]) -> None:
    settings = settings_factory(**DB, db_host="db.internal", db_port=6543)
    assert settings.database_url is not None
    assert settings.database_url.get_secret_value() == (
        "postgresql+psycopg://app_user:hunter2@db.internal:6543/variable_pay"
    )


def test_database_url_defaults_host_and_port(settings_factory: Callable[..., Settings]) -> None:
    settings = settings_factory(**DB)
    assert settings.database_url is not None
    assert "@localhost:5432/variable_pay" in settings.database_url.get_secret_value()


def test_database_password_special_characters_are_escaped(
    settings_factory: Callable[..., Settings],
) -> None:
    settings = settings_factory(**{**DB, "db_password": "p@ss:/w#rd"})
    assert settings.database_url is not None
    url = settings.database_url.get_secret_value()
    assert "p@ss:/w#rd" not in url
    assert url.count("@") == 1


@pytest.mark.parametrize("missing", ["db_user", "db_password", "db_name"])
def test_database_url_is_none_when_a_part_is_missing(
    settings_factory: Callable[..., Settings], missing: str
) -> None:
    settings = settings_factory(**{k: v for k, v in DB.items() if k != missing})
    assert settings.database_url is None


def test_database_password_is_not_exposed_in_repr(
    settings_factory: Callable[..., Settings],
) -> None:
    settings = settings_factory(**DB)
    assert "hunter2" not in repr(settings)
    assert "hunter2" not in str(settings)


@pytest.mark.parametrize("port", [0, 70000])
def test_invalid_db_port_is_rejected(settings_factory: Callable[..., Settings], port: int) -> None:
    with pytest.raises(ValidationError):
        settings_factory(db_port=port)


@pytest.mark.parametrize("env", ["staging", "production"])
def test_deployed_environments_require_database_settings(
    settings_factory: Callable[..., Settings], env: str
) -> None:
    with pytest.raises(ValidationError):
        settings_factory(app_env=env)


def test_production_requires_https_origins(settings_factory: Callable[..., Settings]) -> None:
    with pytest.raises(ValidationError):
        settings_factory(
            app_env="production",
            **DB,
            allowed_origins="http://pay.example.com",
        )
    settings = settings_factory(
        app_env="production",
        **DB,
        allowed_origins="https://pay.example.com",
    )
    assert settings.is_production


def test_auto_migrate_defaults_to_on_in_development_only(
    settings_factory: Callable[..., Settings],
) -> None:
    assert settings_factory(app_env="development").auto_migrate_enabled is True
    assert settings_factory(app_env="test").auto_migrate_enabled is False
    off = settings_factory(app_env="development", auto_migrate_on_startup=False)
    assert off.auto_migrate_enabled is False


@pytest.mark.parametrize("env", ["staging", "production"])
def test_auto_migrate_is_refused_outside_development(
    settings_factory: Callable[..., Settings], env: str
) -> None:
    with pytest.raises(ValidationError):
        settings_factory(app_env=env, auto_migrate_on_startup=True, **DB)


@pytest.mark.parametrize("env", ["staging", "production"])
def test_auto_migrate_is_never_enabled_outside_development(
    settings_factory: Callable[..., Settings], env: str
) -> None:
    assert settings_factory(app_env=env, **DB).auto_migrate_enabled is False
