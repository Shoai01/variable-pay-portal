"""Alembic environment. The URL comes from application settings (DB_* variables)."""

from sqlalchemy import create_engine, pool

import app.db.models  # noqa: F401  (registers models on Base.metadata)
from alembic import context
from app.core.config import get_settings
from app.db.base import Base

config = context.config
target_metadata = Base.metadata


# Namespaced so a shared database's own alembic_version table is never touched.
VERSION_TABLE = "variable_pay_alembic_version"


def _database_url() -> str:
    # app.db.migrate passes the URL explicitly; the CLI falls back to settings/.env.
    explicit = config.attributes.get("database_url")
    if explicit:
        return str(explicit)
    url = get_settings().database_url
    if url is None:
        raise RuntimeError("DB_USER, DB_PASSWORD and DB_NAME must be set to run migrations")
    return url.get_secret_value()


def run_migrations_offline() -> None:
    context.configure(
        url=_database_url(),
        target_metadata=target_metadata,
        literal_binds=True,
        compare_type=True,
        version_table=VERSION_TABLE,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    engine = create_engine(_database_url(), poolclass=pool.NullPool)
    with engine.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
            version_table=VERSION_TABLE,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
