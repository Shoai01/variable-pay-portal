# Manager Grading Work Record

Track ownership and progress on `feature/manager-grading`. Use the [implementation plan](MANAGER_GRADING_IMPLEMENTATION_PLAN.md) for scope, dependencies, and acceptance checks.

| Step | Work | Owner | Status |
| --- | --- | --- | --- |
| 1 | Retire out-of-scope screens and APIs | Codex | Complete in `2a13a6a`. Frontend and backend suites passed and the production build succeeded. |
| 2 | Confirm final grade submission | Claude | Complete in `9b42f26`. Review added a check that the saved grades match the confirmation. All 16 grading view tests passed. |
| 3 | Reopen one employee grade with a required Payroll comment | Codex | Complete for open grading windows in `c363373`. PostgreSQL tests covered concurrent reopening, schema, and audit history. After-close corrections await Payroll's decision. |
| 4 | Prepare the Payroll grading export | Claude | Reviewed and tested as a draft. Sample at `sample_data/grading_export_sample.xlsx`. Waiting for Payroll to confirm the file format, columns, and included grade statuses. |
| 5 | Add Google and Microsoft SSO for managers | Codex | Implemented with signed mock providers. Invitations bind each active Manager to an approved directory identity. IT registration and live verification are pending. See [setup and verification](MANAGER_SSO.md). |
| 6 | Deliver email reminders | Codex | Manual Payroll delivery committed in `ea4328f`, with email disabled by default. Live relay validation and automatic timing are pending. |
| 7 | Validate employee registration against the approved workbook | Claude | Planned. Prashant Desai needs to provide the Excel template. |
| 8 | Run integration, regression, and build checks | Codex | Planned. Run against the combined release. |
| 9 | Run acceptance testing and fix defects | Payroll and a manager, coordinated by Codex | Planned. Codex and Claude address defects in their respective steps. Payroll signs off. |
| 10 | Deploy and verify the release | Codex with Finance and IT | Planned. Finance and IT confirm hosting and provide deployment access. |

Steps 1–3 and the draft export are in separate commits. The combined review passed 140 frontend tests, 218 backend tests outside PostgreSQL, and 18 PostgreSQL tests. The production frontend build and Alembic migration checks also passed. Ownership for steps 5–10 is proposed.

Step 5 verification on 2026-12-11 passed the full backend suite (262 tests including disposable PostgreSQL 16 migration and schema checks), 144 frontend tests and the production build. A subsequent role-change regression passed in the 30-test SSO and password-auth run. Alembic reports one head, `b3c7d8e9f0a1`. The frontend runtime audit found no advisories. The backend lockfile audit reported existing findings in `filelock` and `opentelemetry-api`. Live provider acceptance remains with IT.
