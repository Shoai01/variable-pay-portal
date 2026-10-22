from fastapi.testclient import TestClient
from sqlalchemy import inspect

from app.core.config import Settings
from app.db.base import Base
from app.db.session import create_db_engine
from app.main import create_app


def _tables(settings: Settings) -> set[str]:
    engine = create_db_engine(settings)
    try:
        return set(inspect(engine).get_table_names())
    finally:
        engine.dispose()


def test_startup_creates_all_tables_when_auto_migrate_is_on(fresh_db_settings: Settings) -> None:
    assert _tables(fresh_db_settings) == set()
    settings = fresh_db_settings.model_copy(update={"auto_migrate_on_startup": True})
    with TestClient(create_app(settings)) as client:  # entering the context runs startup
        assert client.get("/api/v1/health").status_code == 200
    assert set(Base.metadata.tables) <= _tables(settings)


def test_startup_leaves_database_alone_when_auto_migrate_is_off(
    fresh_db_settings: Settings,
) -> None:
    with TestClient(create_app(fresh_db_settings)):
        pass
    assert _tables(fresh_db_settings) == set()
