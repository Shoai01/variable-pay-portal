# Manager Grading Work Record

Track ownership and progress on `feature/manager-grading`. Use the [implementation plan](MANAGER_GRADING_IMPLEMENTATION_PLAN.md) for scope, dependencies, and acceptance checks.

| Step | Work | Owner | Status |
| --- | --- | --- | --- |
| 1 | Retire out-of-scope screens and APIs | Codex | Complete in `2a13a6a`. Frontend and backend suites passed and the production build succeeded. |
| 2 | Confirm final grade submission | Claude | Complete in `9b42f26`. Review added a check that the saved grades match the confirmation. All 16 grading view tests passed. |
| 3 | Reopen one employee grade with a required Payroll comment | Codex | Complete for open grading windows in `c363373`. PostgreSQL tests covered concurrent reopening, schema, and audit history. After-close corrections await Payroll's decision. |
| 4 | Prepare the Payroll grading export | Claude | Reviewed and tested as a draft. Sample at `sample_data/grading_export_sample.xlsx`. Waiting for Payroll to confirm the file format, columns, and included grade statuses. |
| 5 | Add Google and Microsoft SSO for managers | Claude | Planned. Needs IT app registrations, account matching rules, and test accounts. |
| 6 | Deliver email reminders | Codex | Planned. Needs Payroll reminder rules and the IT email relay and sender. |
| 7 | Validate employee registration against the approved workbook | Claude | Planned. Prashant Desai needs to provide the Excel template. |
| 8 | Run integration, regression, and build checks | Codex | Planned. Run against the combined release. |
| 9 | Run acceptance testing and fix defects | Payroll and a manager, coordinated by Codex | Planned. Codex and Claude address defects in their respective steps. Payroll signs off. |
| 10 | Deploy and verify the release | Codex with Finance and IT | Planned. Finance and IT confirm hosting and provide deployment access. |

Steps 1–3 and the draft export are in separate commits. The combined review passed 140 frontend tests, 218 backend tests outside PostgreSQL, and 18 PostgreSQL tests. The production frontend build and Alembic migration checks also passed. Ownership for steps 5–10 is proposed.
