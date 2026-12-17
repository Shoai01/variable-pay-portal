# Variable Pay Portal session handoff

Snapshot taken on 2026-12-11. Start with [AGENTS.md](../AGENTS.md) and its required reading. Confirm the current branch and worktree before acting on this snapshot. Update the handoff after meaningful changes so the next session has current context.

## Local portal routing

On `main`, open `http://localhost:5173/variable-pay/`. Vite serves the portal there and forwards `/variable-pay/api/v1/...` to FastAPI on port `8000` under `/api/v1/...`. Set `FRONTEND_BASE_URL` to the portal URL, including `/variable-pay`, so generated links return to the portal. See the [frontend README](../frontend/README.md) for production routing.

Verified on 2026-12-17 with the production build, 172 frontend tests, 248 backend tests, and dev and preview smoke tests for login, employee import preview, and template download against a disposable SQLite backend. The 19 PostgreSQL tests were skipped because test database credentials were unset.

## Manager grading release

Step 5 adds Manager SSO. Its migration `b3c7d8e9f0a1` follows reminder revision `a2b6c7d8e9f0`, committed in `ea4328f`. Both SSO providers are disabled by default. The commit review passed 61 targeted backend tests, 19 PostgreSQL tests, 9 targeted frontend tests, and the production build. See [Manager SSO](MANAGER_SSO.md) for mock development, Admin invitations, and IT acceptance.

Use the [Manager Grading Implementation Plan](MANAGER_GRADING_IMPLEMENTATION_PLAN.md) on `feature/manager-grading`. The full portal, including the now-committed employee enrollment feature, is preserved on the local `archive/full-portal` branch at `53f4ae4`. The original snapshot below describes the state before that archive was created.

Scope cleanup removed the compensation screens and their registered APIs from the grading release. Payroll retains the manager compliance API, and grading and audit records are preserved. The system-wide audit report and export are unavailable in the grading release. Alembic migrations and stored records were left intact.

Final grade submission asks the manager to confirm. On the grading sheet, Payroll can now reopen one submitted grade in the selected open window with a required comment of up to 255 characters. The assigned manager sees the comment, can save correction drafts, and locks the grade again by resubmitting. Grade history preserves the prior grade and comment and is linked from the audit event. After-close corrections still require Payroll's decision.

The grading changes are in separate commits on `feature/manager-grading`. Apply migration `f1a5b6c7d8e9` before running the updated backend against an existing database. The Payroll Excel export includes submitted grades for the selected quarter, the submitter's work email, and the employee's join and exit dates. Payroll reviews the workbook during acceptance testing.

The manual Payroll reminder action now supports optional SMTP delivery for active managers with pending grades in an open window. Apply migration `a2b6c7d8e9f0` for reminder request deduplication. Email stays off until IT supplies the relay and sender. Automatic timing is still open. See the [backend setup](../backend/README.md#grading-reminder-email).

The review passed 218 backend tests in the default suite and the 18 PostgreSQL tests on a disposable PostgreSQL 16 instance. Database coverage includes the migration, schema drift, append-only history, and concurrent reopen requests. The combined frontend passed all 140 tests and the production build. Full lint and type-check cleanup remains pending.

## Product and code map

The portal is an internal FY27 compensation workflow. Payroll maintains employee data, grading windows, salary history, company performance, policy versions and payout runs. Managers grade assigned employees within Payroll-controlled windows. The product requirements limit Admin to account management. [Open questions](OPEN_QUESTIONS.md) tracks business decisions still awaiting confirmation.

- **Backend:** FastAPI under `/api/v1`, SQLAlchemy/PostgreSQL, Pydantic schemas and Alembic migrations. Start at [`app/main.py`](../backend/app/main.py) and the [router registry](../backend/app/api/v1/__init__.py). Business logic is primarily in `backend/app/services/`, with tests in `backend/app/tests/`. [Auth dependencies](../backend/app/api/v1/auth.py) resolve the current user and enforce CSRF where wired. Check backend role and record scope for each protected operation.
- **Frontend:** React, Vite, JavaScript and Tailwind. [`App.jsx`](../frontend/src/app/App.jsx) and [`AppLayout.jsx`](../frontend/src/components/layout/AppLayout.jsx) wire the role-based navigation. Feature folders contain components, hooks and API modules. The shared [API client](../frontend/src/lib/api/client.js) sends the session cookie and handles the CSRF token. Shared UI is under `frontend/src/components/` and design tokens are under `frontend/src/styles/`.
- **Implemented flows:** Local-password sessions and account onboarding, employee spreadsheet preview and commit, manager-scoped employee lists and grading, grading windows and history, dashboards, salary history and import, company performance, policy versioning, payout preview/run, reminders and reports. Audit reporting is registered under `/api/v1/reports`. The starter READMEs and some architecture stage labels predate these features. Consult the code and tests for current behavior.
- **Grading and imports:** The default window spans 20 calendar days inclusive in `Asia/Kolkata` pending business confirmation. `Not Payable` requires a reason. Preserve grades and salary history during employee imports. Keep upload limits, validation, preview and transactional audit behavior intact.

## Archived enrollment snapshot

- At inspection, `main` was one commit ahead of the local `origin/main` tracking ref. `HEAD` was `c318a15` (`feat(grading): Not Payable reason popup with quick tags`).
- The worktree already contained an uncommitted manual enrollment feature. It adds a Payroll-only active manager selector (`GET /api/v1/employees/managers`) and a Payroll-only, CSRF-protected employee create route (`POST /api/v1/employees`) with an audit entry. The employee list opens the enrollment form and refreshes after creation.
- Backend files for this slice are [`api/v1/employees.py`](../backend/app/api/v1/employees.py), [`schemas/employee.py`](../backend/app/schemas/employee.py), [`services/employee_service.py`](../backend/app/services/employee_service.py) and [`test_employees.py`](../backend/app/tests/integration/test_employees.py). Frontend files are [`employeeApi.js`](../frontend/src/features/employees/api/employeeApi.js), [`EmployeeListView.jsx`](../frontend/src/features/employees/components/EmployeeListView.jsx), [`CreateEmployeeModal.jsx`](../frontend/src/features/employees/components/CreateEmployeeModal.jsx) (untracked at inspection) and [`EmployeeListView.test.jsx`](../frontend/src/tests/EmployeeListView.test.jsx).
- If the next task is to finish enrollment, review its diff and confirm the approved EID and manager-assignment rules before merging. Recheck validation, role boundaries, duplicate handling and the create/audit transaction on PostgreSQL.

## Decisions and gaps to carry forward

- Payout policy still awaits business approval. [`policy_service.py`](../backend/app/services/policy_service.py) currently seeds an active default with hardcoded grade factors, including Grade D, and other calculation inputs. Treat this behavior as an unresolved conflict with the requirements. Confirm grade options, weighting, pay basis, eligibility and proration before relying on payout results.
- The [reports router](../backend/app/api/v1/reports.py) allows Admin to read manager grading compliance and access audit reports. Review those scopes against the accounts-only Admin requirement before changing or relying on them.
- The [automated reminder function](../backend/app/jobs/reminders.py) writes audit entries. No in-repo scheduler calling it was found. Confirm the delivery channel, recipients and cadence with the business.

## Local setup and verification

- Backend setup is in the [backend README](../backend/README.md). From `backend/`, use the Python 3.11+ virtual environment and run `uvicorn app.main:app --reload --no-access-log`. Configure a dedicated local database through the ignored root `.env` using the [template](../.env.example). Development can apply Alembic migrations on startup. Staging and production require a separate migration step. The Alembic version table is `variable_pay_alembic_version`.
- Frontend commands from `frontend/` are `npm ci`, `npm run dev`, `npm test` and `npm run build`. See [the frontend environment template](../frontend/.env.example) for `VITE_API_BASE_URL`.
- This session ran `python -m pytest app/tests/integration/test_employees.py app/tests/integration/test_grading.py` from `backend/` using the local virtual environment. All 26 tests passed on SQLite with one Starlette TestClient deprecation warning. `python -m alembic heads` reported one head, `e0f4a5b6c7d8`.
- From `frontend/`, `npm.cmd run test -- src/tests/EmployeeListView.test.jsx src/tests/GradingView.test.jsx` passed all 13 targeted tests.
- Full suites, PostgreSQL integration tests, migration execution and deployment were outside this verification. PostgreSQL tests under `backend/app/tests/integration/db/` require `TEST_DB_USER` and `TEST_DB_PASSWORD` for a test role with `CREATEDB`.
