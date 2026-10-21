# Product Requirements

## Purpose
Standalone internal portal for employee Excel import, quarterly manager grading, variable-pay calculations, salary increment history, dashboard, reminders and auditability.

## Roles
- Admin: manage users/system configuration according to explicit permissions.
- Payroll/HR: import and maintain employee data; maintain salary history; perform authorized policy/calculation operations.
- Manager: view assigned employees and submit quarterly grades for them.
Permissions must be confirmed; do not assume every Admin may view all salary data.

## Capabilities
1. Employee master import from Excel.
2. Employee and manager assignment maintenance.
3. Quarterly grading for FY27 Q1–Q4, with history.
4. Grade options in source material: A, B, C, D, Not Payable. D appears in Excel but not MoM; confirm before enabling.
5. Not Payable requires a reason.
6. Grading within the first 20 days after quarter end; calendar/working days and exact timestamps are unconfirmed.
7. Configurable variable-pay policy and internal calculation.
8. Salary increment history for last three financial years.
9. Dashboard, reminders, reports and audit trail.

## Excel fields observed
EID, Employee Name, Joined on, Resigned on, Exit on, Manager, FY27 Q1, FY27 Q2, FY27 Q3, FY27 Q4. Notes say Payroll maintains columns A–F. Decide import semantics before implementation.

## Calculation policy is not finalized
Handwritten material appears to suggest Grade A/B/C/D factors of 100/80/60/40%, 80% employee-grade plus 20% company-performance weighting, and salary bands such as 5–10L and 10–20L. These are illustrative and must not be hardcoded as approved policy.

Policy must define eligible variable-pay basis, grade mapping, company performance source/period/weighting, salary-band meaning, eligibility/proration, quarterly versus annual calculation, how quarter grades combine, rounding/caps/floors, Not Payable behavior, correction/recalculation rules, policy effective dates, approvals and payroll export.

## Salary history
Confirm exact fields, source data, permissions and editability. Store salary history separately and audit changes.

## Non-functional requirements
Server-side authorization, auditability, reliable imports, privacy, tests, migrations, reproducible builds, backups, secure logging and accessible professional UI.
