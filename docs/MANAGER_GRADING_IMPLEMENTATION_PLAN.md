# Manager Grading Implementation Plan

The estimate is **10–12 working days for one developer**, including 3–5 days for regression testing, Payroll acceptance testing, and fixes. The meeting notes set a target of the beginning of January 2027. Confirm the release date after the external dependencies and acceptance testing are scheduled.

The full portal is preserved on the local `archive/full-portal` branch at `53f4ae4`. Build the grading release on `feature/manager-grading` and update this plan as steps are verified. Follow the [development workflow](DEVELOPMENT_WORKFLOW.md).

## Release scope

- **Managers** sign in with Google or Microsoft, view assigned employees, save drafts, submit final grades, receive email reminders, and correct grades reopened by Payroll.
- **Payroll** registers employees, maintains manager assignments, manages grading windows, tracks completion, reopens an individual employee's submitted grade with a required comment, and exports grading data. Grade and audit history support this workflow.
- **Admin** manages login accounts and manager onboarding.
- Salary history, company performance, payout policies, payout calculations, and payout reports are outside the agreed scope. WhatsApp was proposed for future consideration.

## Build order and effort

| Order | Work | Working days |
| --- | --- | ---: |
| 1, 4 | Retire out-of-scope features and add grading export | 1 |
| 2–3 | Final submission confirmation and Payroll reopening | 2 |
| 5–6 | Manager SSO and email reminders | 2 |
| 7 | Adapt employee registration to the approved workbook | 1 |
| 8 | Regression and integration testing | 2–3 |
| 9 | Payroll acceptance testing, fixes, and retesting | 1–2 |
| 10 | Finance server assessment, deployment, and verification | 1 |
| | **Total working effort** | **10–12** |

Start the external setup below alongside step 1. Once scope cleanup passes its checks, move on to final submission confirmation. If Payroll decisions are still pending when you reach reopening or export, continue with the next ready step. Approval, access, workbook delivery, and scheduling can extend calendar time.

## External dependencies to start in parallel

| Owner | Needed | Used by |
| --- | --- | --- |
| Payroll | Confirm whether an individual submitted grade can be reopened after the quarter window closes. | Step 3 |
| Payroll | Confirm export format and columns, and which grade statuses to include. Confirm reminder recipients, triggers, and cadence. | Steps 4 and 6 |
| IT | Provide Google and Microsoft app registrations, approved manager account matching rules, test accounts for each provider, and an approved email relay and sender. | Steps 5 and 6 |
| Prashant Desai | Provide the employee registration Excel template. | Step 7 |
| Finance and IT | Assess Finance server feasibility and confirm the test environment, HTTPS URL, deployment access, database, and ability to reach the SSO providers and email relay. | Steps 5, 6, and 10 |
| Payroll and a manager | Provide a test cycle and time for acceptance testing and Payroll sign-off. | Step 9 |

## Implementation checklist

### 1. Retire out-of-scope screens and APIs

- [x] Remove salary history, company performance, policy management, payout calculator, and payout report entry points from the release. Remove their backend API registration and any dashboard dependencies. Retain sign-in and account administration, employee registration and manager assignments, grading windows, manager grading, grading progress and history, and in-portal grading alerts. Keep existing stored records while retention decisions are pending.
- Review shared report routes individually so the release exposes only approved grading and audit access. Start with [App.jsx](../frontend/src/app/App.jsx), [AppLayout.jsx](../frontend/src/components/layout/AppLayout.jsx), the [API router registry](../backend/app/api/v1/__init__.py), and the [dashboard service](../backend/app/services/dashboard_service.py).
- Done when the retired screens are absent, direct requests to retired APIs fail, and Payroll, Manager, and Admin can still complete their in-scope tasks.
- The grading release retains the Payroll-only manager compliance API and grading history. The former Reports screen and system-wide audit download are retired because they include payout and other non-grading records. The grading-only export is planned in step 4.
- Verified with the production frontend build, 126 frontend tests, and 213 backend tests. The 17 PostgreSQL tests were skipped because test database credentials were unavailable. ESLint was unavailable locally, and Ruff, mypy, and Prettier reported existing issues outside the new behavior.

### 2. Confirm final grade submission

- [x] Add a confirmation dialog to **Submit Grades**. Warn managers that submitted grades will be locked and show how many employees will remain pending. Cancel returns to the sheet with edits intact. **Save as Draft** keeps its existing flow.
- Reuse the existing modal and grade-save path. Start with [GradingView.jsx](../frontend/src/features/grading/components/GradingView.jsx), [useGradingSheet.js](../frontend/src/features/grading/hooks/useGradingSheet.js), and [GradingView.test.jsx](../frontend/src/tests/GradingView.test.jsx).
- Done when clicking Submit opens the dialog, cancelling sends no save request, confirming submits once, and the existing backend lock and `Not Payable` validation still pass.
- The confirmation submits the exact set of grades shown in the dialog. The production build and all 16 grading view tests passed during review.

### 3. Add Payroll-only reopening for an employee grade

- [x] Let Payroll select one employee's submitted grade for the quarter and enter a required reopening comment. Show the reopened grade to Payroll and the assigned manager. Preserve the prior grade, comment, actor and timestamp in append-only grade history and link that record from the audit event. Lock the corrected grade again on resubmission.
- Use Alembic if schema changes are required. Start with the [grading router](../backend/app/api/v1/grading.py), [grading service](../backend/app/services/grading_service.py), [grade models](../backend/app/db/models/grade.py), and [grading integration tests](../backend/app/tests/integration/test_grading.py).
- Done when Payroll can reopen the selected employee's grade with a comment, the assigned manager can correct that grade, and other submitted grades stay locked. Test blank comments, Manager and Admin denial, employee and quarter scope, repeated requests, and audit history. Confirm the after-close rule before enabling corrections after the quarter closes.
- Reopening uses the existing draft state for grading progress and adds a **Reopened** status on the grading sheet. The comment stays visible during draft saves and is retained in history after resubmission. Release migration `f1a5b6c7d8e9` adds grade revisions and comment fields.

### 4. Add the Payroll grading export

- [ ] After Payroll confirms the format and columns, add a quarter-based export of grading records. Proposed fields are employee ID and name, manager, quarter, grade, `Not Payable` reason, and submission date. Reuse safe spreadsheet serialization where possible.
- Add a download action in the Payroll grading or reports view. Start with the [reports router](../backend/app/api/v1/reports.py) and [report service](../backend/app/services/report_service.py).
- Done when exported rows match the selected quarter and approved status rules, spreadsheet formula-leading values are handled safely, and Manager and Admin access is denied.
- Built with the proposed layout (submitted grades only): **Export Grades** on the Payroll grading screen. A sample with made-up data is at `sample_data/grading_export_sample.xlsx` (not in git). Stays unchecked until Payroll confirms the format, columns, and statuses.

### 5. Add Google and Microsoft SSO for managers

The implementation and local provider simulator are available. The checkbox remains open for IT test-environment verification. See [Manager SSO setup](MANAGER_SSO.md).

- [ ] Implement manager login through both providers, match approved identities to existing active manager accounts, and reuse the portal session and CSRF model. Supply placeholder configuration in `.env.example`. Follow the [auth plan](AUTH_PLAN.md).
- Start with the [auth router](../backend/app/api/v1/auth.py), [auth service](../backend/app/services/auth_service.py), [settings](../backend/app/core/config.py), and [LoginPage.jsx](../frontend/src/routes/LoginPage.jsx).
- Done when both providers work in the test environment, identities outside the approved account rules are denied, logout works, and existing Payroll and Admin access follows the approved role rules.

### 6. Deliver grading reminders by email

- [ ] Wire the approved email relay to the existing grading reminder workflow. Use the agreed recipient rules, triggers, and cadence. Track delivery attempts and failures separately from in-portal alerts, and guard against duplicate delivery on retry.
- Start with the [notification service](../backend/app/services/notification_service.py), [notification router](../backend/app/api/v1/notifications.py), [reminder job](../backend/app/jobs/reminders.py), and [notification tests](../backend/app/tests/integration/test_notifications.py).
- Done when eligible test managers receive reminders, failures are recorded accurately, retries do not duplicate messages, and completed or ineligible managers are excluded according to the approved rules.
- The manual Payroll action now supports configurable email delivery. Email remains disabled by default. Automatic timing and the approved relay and sender still need confirmation.
- Verified the manual path with fake SMTP, the browser retry flow, and PostgreSQL migration and concurrency checks.

### 7. Match employee import to the approved template

- [ ] Compare the approved workbook to the existing importer. Update header mapping and field validation as needed. Keep preview, manager assignment validation, transactional commit, audit logging, and file and row limits. Use synthetic data in fixtures.
- Start with the [import router](../backend/app/api/v1/imports.py), [import service](../backend/app/services/import_service.py), and [EmployeeImportModal.jsx](../frontend/src/features/employees/components/EmployeeImportModal.jsx).
- Done when a representative workbook previews and imports correctly, malformed and duplicate rows are handled according to the approved rules, and existing grades and salary history are preserved.

### 8. Run integration and regression checks

- [ ] Run the backend and frontend suites, frontend production build, and configured lint and type checks. Run PostgreSQL integration tests and validate Alembic migrations against a disposable test database. Run the dependency checks required by the development workflow.
- [ ] Verify authorization and record scope for all three roles. Cover grade locking, reopening and resubmission, both SSO providers, reminder success and failure, import preview and commit, grading export, and disabled APIs. Record the commands, results, and any skipped checks.

### 9. Run Payroll acceptance testing and fix defects

- [ ] In the test environment, have Payroll register employees, open a quarter, send reminders, and verify completion. Have a manager sign in, save a draft, confirm submission, and check the lock. Payroll then reopens a single employee grade with a comment. The manager resubmits that grade, and Payroll reconciles the grading export and audit history.
- [ ] Fix and retest release-blocking defects. Record Payroll acceptance and any remaining limitations before rollout.

### 10. Deploy and verify the release

- [ ] If Finance and IT confirm hosting feasibility, deploy to the approved Finance server. Apply reviewed migrations separately from app startup, confirm backup and rollback steps, and verify health, HTTPS, both SSO callbacks, and email delivery in the approved environment.
- [ ] Verify the launch requirements in [AGENTS.md](../AGENTS.md), including the verified custom domain, favicon, Privacy Policy and Terms pages, and removal of generator branding. Update the [session handoff](SESSION_HANDOFF.md) with release status and the first remaining task.

## Tracking the work

Finish and review each slice with its tests before checking it off. Use focused commits on `feature/manager-grading`. Record new business or permission questions in [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md).
