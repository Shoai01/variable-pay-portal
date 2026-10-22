from collections.abc import Generator

from fastapi import Request
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings
from app.db.session import create_db_engine, create_session_factory

_session_factory: sessionmaker[Session] | None = None


def get_db(request: Request) -> Generator[Session, None, None]:
    """Provide a transactional database session per request."""
    global _session_factory
    factory = getattr(request.app.state, "db_session_factory", None)
    if factory is None:
        if _session_factory is None:
            settings = get_settings()
            engine = create_db_engine(settings)
            _session_factory = create_session_factory(engine)
        factory = _session_factory
    with factory() as session:
        yield session
