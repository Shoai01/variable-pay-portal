from pathlib import Path

from alembic.config import Config
from alembic.script import ScriptDirectory

from app.db.base import Base

BACKEND_DIR = Path(__file__).resolve().parents[3]


def test_alembic_has_a_single_head_or_none() -> None:
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    scripts = ScriptDirectory.from_config(config)
    assert len(scripts.get_heads()) <= 1


def test_alembic_ini_contains_no_database_url() -> None:
    assert "sqlalchemy.url" not in (BACKEND_DIR / "alembic.ini").read_text()


def test_metadata_uses_naming_convention() -> None:
    assert Base.metadata.naming_convention["pk"] == "pk_%(table_name)s"
