# Backend

FastAPI modular monolith. See `../docs/ARCHITECTURE.md`.

- `app/api/v1/` thin routers only; business rules live in `app/services/` and `app/domain/`
- `app/domain/` pure policy/calculation rules (Decimal only, no I/O)
- `app/repositories/` data access; `app/db/models/` SQLAlchemy models
- `app/core/` settings, redacted JSON logging, safe error handling, request-ID/security-header middleware
- `alembic/` migrations (never create/alter schema at app startup)
- `app/tests/` unit, integration and security (authorization/IDOR) tests

## Setup

Requires Python 3.11+. From this directory:

```bash
python -m venv .venv
.venv/Scripts/activate            # Windows; use `source .venv/bin/activate` elsewhere
pip install -r requirements-dev.txt
cp ../.env.example ../.env        # then edit; .env is git-ignored
```

`requirements.txt` / `requirements-dev.txt` pin direct dependencies; `requirements.lock` is the full
resolved set from the environment the project was verified in.

## Run

```bash
uvicorn app.main:app --reload --no-access-log
# GET http://127.0.0.1:8000/api/v1/health
```

`--no-access-log` is intentional: the app logs one redacted line per request (path only, no query string).

## Checks

```bash
ruff check . && ruff format --check .
mypy
pytest
pip-audit -r requirements.txt
```

## Migrations

The connection URL is built from `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT` and `DB_NAME`
(environment or `.env`) by `app/core/config.py`; `alembic/env.py` uses it. Special characters in the
password are escaped automatically.

```bash
alembic revision --autogenerate -m "describe change"   # then review and edit the file
alembic upgrade head
alembic upgrade head --sql        # offline SQL review, needs no database
```

**Tables on startup (development only).** With `APP_ENV=development` the service applies pending
migrations when it starts (`AUTO_MIGRATE_ON_STARTUP`, on by default there), so a fresh, empty
database gets all tables. This runs the versioned Alembic migrations, never `create_all()`. It is
refused in staging/production, where migrations are a deliberate deployment step
(`AGENTS.md` rule 7). Point `DB_NAME` at a database dedicated to this portal: the migration history
is tracked in `variable_pay_alembic_version`, and table names such as `users` and `audit_logs` would
collide with another application's.

`audit_logs` and `quarterly_grade_history` are append-only: a database trigger rejects
UPDATE, DELETE and TRUNCATE.

## PostgreSQL tests

Tests that need a real server are skipped unless `TEST_DB_USER` and `TEST_DB_PASSWORD` are set
(optionally `TEST_DB_HOST`, `TEST_DB_PORT`). Each test creates its own throwaway database and drops
it afterwards; the user needs the CREATEDB privilege.

```bash
TEST_DB_USER=postgres TEST_DB_PASSWORD=... pytest      # PowerShell: $env:TEST_DB_USER="postgres"
```

## Status

Stage 0 foundation plus the initial schema: 11 tables from the ER diagram (see
`app/db/models/`), one migration, health endpoint, config, logging, errors, CORS and security
headers. There is no authentication or business logic yet. Weighting, salary bands and
eligibility/proration are not modelled until the policy is approved.
