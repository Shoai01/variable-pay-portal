# Proposed Architecture

## Approach
Start with a modular monolith, not microservices. Keep business modules inside one FastAPI backend; deploy frontend/API/database as separate components if hosting permits.

## Layers
1. React + Vite + JavaScript frontend.
2. FastAPI REST API.
3. Application/service layer.
4. Domain layer for policy and calculation rules.
5. Repository/data-access layer with SQLAlchemy.
6. PostgreSQL with Alembic migrations.
7. Scheduled job for reminders.
8. Configured notification provider if email is approved.

## Backend structure
```text
backend/app/
  main.py
  api/v1/                 # auth, employees, imports, grading, policies, calculations, salary_history, dashboard, notifications, audit
  core/                   # config, security, logging, errors
  db/models/
  schemas/
  repositories/
  services/               # import, grading, policy, eligibility, calculation, history, notifications, audit
  jobs/
  tests/
backend/alembic/
```

## Frontend structure
```text
frontend/src/
  app/
  routes/
  features/               # dashboard, employees, import, grading, policies, calculations, salary-history, reports, users
  components/ui/
  components/data-table/
  lib/api/
  lib/auth/
  styles/
  tests/
```

## Data principles
- Use internal primary keys; EID is a unique business identifier.
- Store each quarterly grade as its own record keyed by employee and quarter.
- Store quarter definitions and grading windows explicitly.
- Version policies with effective dates.
- Store calculation result, policy version, input snapshot, output, status, actor and timestamp.
- Store salary history separately from employee master data.
- Audit imports, employee updates, grades, policy changes, calculation runs, exports and permission changes.
- Use DB constraints, transactions and uniqueness rules.

## API principles
Version routes (e.g. `/api/v1`), use explicit request/response schemas, bounded pagination, consistent errors and request IDs. Never trust client-supplied role or manager scope. Use transactions for imports/calculations and duplicate-run protection where needed.
