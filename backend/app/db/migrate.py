"""Programmatic Alembic upgrade, used for development-only startup migration."""

import logging
from pathlib import Path

from alembic.config import Config

from alembic import command
from app.core.config import Settings

logger = logging.getLogger("app.db.migrate")

BACKEND_DIR = Path(__file__).resolve().parents[2]


def upgrade_to_head(settings: Settings) -> None:
    """Apply all pending migrations. Never used in staging/production (see Settings)."""
    url = settings.database_url
    if url is None:
        raise RuntimeError("DB_USER, DB_PASSWORD and DB_NAME must be set to run migrations")
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.attributes["database_url"] = url.get_secret_value()
    command.upgrade(config, "head")
    logger.info("migrations_applied")
