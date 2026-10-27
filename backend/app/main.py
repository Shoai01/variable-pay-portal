import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from starlette.middleware.cors import CORSMiddleware

from app.api.v1 import api_router
from app.core.config import Settings, get_settings
from app.core.errors import register_exception_handlers
from app.core.logging import configure_logging
from app.core.middleware import REQUEST_ID_HEADER, RequestContextMiddleware
from app.db.migrate import upgrade_to_head
from app.db.session import create_db_engine, create_session_factory
from app.services.auth_service import seed_initial_admin

logger = logging.getLogger("app.startup")


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    configure_logging(settings.log_level)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        if settings.auto_migrate_enabled:
            if settings.database_url is None:
                logger.warning("auto_migrate_skipped_database_not_configured")
            else:
                # Development convenience only: applies versioned Alembic migrations (never
                # create_all). Staging/production are rejected by Settings validation.
                upgrade_to_head(settings)

        if (
            settings.database_url is not None
            and settings.seed_admin_username
            and settings.seed_admin_password
            and settings.seed_admin_email
        ):
            try:
                engine = create_db_engine(settings)
                factory = create_session_factory(engine)
                with factory() as session:
                    seeded = seed_initial_admin(session, settings)
                    if seeded:
                        logger.info("initial_admin_seeded", extra={"username": seeded.username})
            except Exception as exc:
                logger.warning("initial_admin_seed_failed", extra={"error": type(exc).__name__})

        yield

    app = FastAPI(
        title=settings.app_name,
        lifespan=lifespan,
        # Interactive docs are only exposed outside production.
        docs_url=None if settings.is_production else "/docs",
        redoc_url=None,
        openapi_url=None if settings.is_production else "/openapi.json",
    )
    register_exception_handlers(app)

    # Middleware added last is outermost: CORS wraps the request context so that
    # error responses also carry CORS headers.
    app.add_middleware(RequestContextMiddleware, enable_hsts=settings.is_production)
    if settings.cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origins,
            allow_credentials=True,
            allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
            allow_headers=[
                "Authorization",
                "Content-Type",
                "X-CSRF-Token",
                "ngrok-skip-browser-warning",
                REQUEST_ID_HEADER,
            ],
            expose_headers=[REQUEST_ID_HEADER],
        )

    app.include_router(api_router, prefix=settings.api_prefix)
    return app


app = create_app()
