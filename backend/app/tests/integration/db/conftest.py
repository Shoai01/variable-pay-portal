"""Fixtures that run against a real PostgreSQL server.

They need TEST_DB_USER and TEST_DB_PASSWORD (and optionally TEST_DB_HOST/TEST_DB_PORT) and are
skipped otherwise. Each test gets a brand-new throwaway database that is dropped afterwards;
no existing database is ever touched.
"""

import os
import uuid
from collections.abc import Iterator

import psycopg
import pytest
from sqlalchemy import Engine
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.migrate import upgrade_to_head
from app.db.session import create_db_engine
from app.tests.conftest import make_settings


def _admin_connection() -> psycopg.Connection:
    user = os.environ.get("TEST_DB_USER")
    password = os.environ.get("TEST_DB_PASSWORD")
    if not user or not password:
        pytest.skip("TEST_DB_USER/TEST_DB_PASSWORD not set; skipping PostgreSQL tests")
    return psycopg.connect(
        host=os.environ.get("TEST_DB_HOST", "localhost"),
        port=int(os.environ.get("TEST_DB_PORT", "5432")),
        user=user,
        password=password,
        dbname="postgres",
        autocommit=True,
        connect_timeout=5,
    )


@pytest.fixture
def fresh_db_settings() -> Iterator[Settings]:
    """Settings pointing at an empty, uniquely named database (no tables)."""
    name = f"vp_test_{uuid.uuid4().hex[:12]}"
    with _admin_connection() as admin:
        admin.execute(f'CREATE DATABASE "{name}"')
        try:
            yield make_settings(
                db_user=os.environ["TEST_DB_USER"],
                db_password=os.environ["TEST_DB_PASSWORD"],
                db_host=os.environ.get("TEST_DB_HOST", "localhost"),
                db_port=int(os.environ.get("TEST_DB_PORT", "5432")),
                db_name=name,
            )
        finally:
            admin.execute(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)')


@pytest.fixture
def migrated_settings(fresh_db_settings: Settings) -> Settings:
    upgrade_to_head(fresh_db_settings)
    return fresh_db_settings


@pytest.fixture
def engine(migrated_settings: Settings) -> Iterator[Engine]:
    engine = create_db_engine(migrated_settings)
    try:
        yield engine
    finally:
        engine.dispose()


@pytest.fixture
def session(engine: Engine) -> Iterator[Session]:
    with Session(engine) as session:
        yield session
