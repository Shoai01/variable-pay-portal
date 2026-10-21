# Backend

FastAPI modular monolith. See `../docs/ARCHITECTURE.md`.

- `app/api/v1/` thin routers only; business rules live in `app/services/` and `app/domain/`
- `app/domain/` pure policy/calculation rules (Decimal only, no I/O)
- `app/repositories/` data access; `app/db/models/` SQLAlchemy models
- `alembic/` migrations (never create/alter schema at app startup)
- `app/tests/` unit, integration and security (authorization/IDOR) tests

Status: structure only. Placeholder files are empty; nothing is implemented yet.
