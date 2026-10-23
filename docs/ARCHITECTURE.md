# Architecture & Codebase Organization

## Approach
The portal follows a modular monolith architecture. All business domains are maintained inside a unified, production-hardened FastAPI backend and modern React (ES modules) frontend, cleanly decoupling business logic, state management, and presentation.

## Core Layers
1. **Frontend Presentation & Views**: React + Vite (ES modules, `.jsx`/`.js`).
2. **Business Logic & State Management**: Custom feature hooks (`useGradingSheet`, `useEmployees`, `useDashboard`, `useUsers`).
3. **Reusable Component System**: Accessible UI primitives (`Button`, `Card`, `StatCard`, `Badge`, `Alert`, `Input`, `Modal`, `DataTable`).
4. **Resilience & Error Boundaries**: Global `ErrorBoundary` catching rendering exceptions with accessible fallback UI.
5. **Centralized API Client**: Typed fetch wrapper (`client.js`, `api/index.js`) with CSRF injection, in-memory tokens, and structured error extraction.
6. **Backend REST API**: Versioned FastAPI routers (`/api/v1/*`) with dependency injection and thin controllers.
7. **Application & Domain Services**: Dedicated service layer (`services/*`) housing pure business logic, manager scoping guards, and financial logic.
8. **Data Layer**: PostgreSQL with SQLAlchemy ORM and versioned Alembic migrations.
9. **Audit Trail**: Immutable historical tables (`QuarterlyGradeHistory`, `AuditLog`) tracking all modifications.

---

## Directory Structure

### Backend Layout
```text
backend/
├── alembic/                      # Database migrations
│   └── versions/
├── app/
│   ├── api/
│   │   ├── deps.py               # Dependency injection (get_db, session factory)
│   │   └── v1/                   # Thin API controllers
│   │       ├── auth.py           # Authentication, session cookies, CSRF
│   │       ├── dashboard.py      # Operational metrics and progress KPIs
│   │       ├── employees.py      # Employee master directory
│   │       ├── grading.py        # Quarterly grading (Stage 3)
│   │       ├── health.py         # System health and readiness probes
│   │       ├── imports.py        # Excel/CSV transactional import
│   │       ├── users.py          # User management and role assignment
│   │       ├── salary_history.py # Salary increment history (Stage 4 stub)
│   │       ├── policies.py       # Policy management (Stage 5 stub)
│   │       ├── calculations.py   # Variable pay calculations (Stage 5 stub)
│   │       ├── notifications.py  # Reminders API (Stage 6 stub)
│   │       └── audit.py          # Audit log exports
│   ├── core/
│   │   ├── config.py             # Pydantic Settings & environment validation
│   │   ├── errors.py             # Typed error hierarchy & exception handlers
│   │   ├── logging.py            # Redacted structured JSON logging
│   │   ├── middleware.py         # Request context and correlation IDs
│   │   └── security.py           # Password hashing & token generation
│   ├── db/
│   │   ├── base.py               # SQLAlchemy declarative Base
│   │   ├── session.py            # Engine and sessionmaker lifecycle
│   │   └── models/               # Explicit database schema definitions
│   ├── domain/                   # Pure business and calculation rules
│   ├── jobs/                     # Scheduled background jobs (reminders)
│   ├── repositories/             # Data access abstractions
│   ├── schemas/                  # Pydantic validation schemas
│   ├── services/                 # Domain business services
│   └── tests/                    # Integration and unit test suites
└── pyproject.toml
```

### Frontend Layout
```text
frontend/
├── src/
│   ├── app/                      # Application root and shell routing
│   │   ├── App.jsx               # View router wrapped with ErrorBoundary & AuthProvider
│   │   └── main.jsx              # DOM entrypoint
│   ├── components/
│   │   ├── data-table/           # Generic sorted, paginated DataTable component
│   │   ├── layout/               # AppLayout shell, navigation sidebar, theme toggle
│   │   └── ui/                   # Reusable UI primitives
│   │       ├── Alert.jsx         # Informational, warning, error, and success banners
│   │       ├── Badge.jsx         # Status and grade tags (strictly non-pill radii)
│   │       ├── BrandLogo.jsx     # Official AutomationEdge brand logo
│   │       ├── Button.jsx        # Functional buttons with loading and icon support
│   │       ├── Card.jsx          # Panel containers
│   │       ├── ErrorBoundary.jsx # Global error boundary fallback component
│   │       ├── Input.jsx         # Accessible form inputs
│   │       ├── Modal.jsx         # Modal dialog overlays
│   │       └── StatCard.jsx      # Standardized KPI summary cards
│   ├── features/                 # Modular domain features
│   │   ├── auth/                 # Login credentials and form
│   │   ├── dashboard/            # Executive KPI view, charts, and useDashboard hook
│   │   ├── employees/            # Employee directory, Excel import, and useEmployees hook
│   │   ├── grading/              # Manager grading sheet, window checks, and useGradingSheet hook
│   │   └── users/                # User administration and useUsers hook
│   ├── lib/
│   │   ├── api/                  # API client, centralized registry, CSRF handling
│   │   ├── auth/                 # AuthContext and session state provider
│   │   ├── formatters.js         # Centralized date, currency, and percentage utilities
│   │   └── utils.js              # Classnames merger (cn)
│   ├── routes/                   # Standalone routes (Login, Privacy Policy, Terms)
│   ├── styles/                   # Design system tokens and globals
│   └── tests/                    # Vitest component and integration tests
├── .env.example                  # Environment configuration template
└── package.json
```

---

## Architecture Principles

### 1. Separation of Business Logic from Presentation
* UI components (`GradingView.jsx`, `EmployeeListView.jsx`, `DashboardView.jsx`) focus strictly on rendering and layout.
* State transitions, API mutations, and input validation are isolated in custom hooks (`useGradingSheet.js`, `useEmployees.js`, `useDashboard.js`, `useUsers.js`).

### 2. Strict Backend Security & Manager Scoping
* Frontend filters and navigation guards are never trusted as security boundaries.
* The backend enforces `employee.manager_id == current_user.id` on every manager query and submission.
* Cross-tenant access is rejected with `403 Forbidden`.

### 3. Error Handling and Resilience
* All mutating backend endpoints return structured errors (`{"error": {"code": "...", "message": "..."}}`).
* The API client (`client.js`) parses error codes and exposes user-friendly messages.
* The React component tree is shielded by `ErrorBoundary.jsx`, preventing blank-screen crashes.

### 4. Zero Hardcoded Business Rules (Rule 1 & Rule 2)
* Variable pay calculations, payout percentages, and proration formulas are blocked from hardcoding until executive policy is approved by Prashant.
* Operates on pure Decimal arithmetic for financial numbers (never binary floating point).
