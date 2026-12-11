# Open Questions: Do Not Silently Decide These

## Policy (blocks final calculation)
- [ ] Is Grade D approved? Excel includes it; MoM mentions A/B/C.
- [ ] Confirm grade payout percentages.
- [ ] Confirm whether 80% grade + 20% company performance is correct.
- [ ] Define company performance source, period, formula and missing-data behavior.
- [ ] Define target/eligible variable-pay basis.
- [ ] Explain salary bands and exact boundaries.
- [ ] Is payout quarterly, annual, or both? If annual, how are four grades combined?
- [ ] Define eligibility/proration for joining, resignation and exit.
- [ ] Define rounding, caps/floors, zero/negative cases and Not Payable behavior.
- [ ] Define correction, recalculation, policy effective dates and approval.

## Workflow
- For the grading-only release, see the [Manager Grading Implementation Plan](MANAGER_GRADING_IMPLEMENTATION_PLAN.md).
- [ ] Calendar or working days for the 20-day grading window? Implemented as 20 calendar days counting both ends, in the Asia/Kolkata business time zone (BUSINESS_TIMEZONE); confirm with the business. Exact cutoff time is midnight at the end of the last day.
- [ ] Can Payroll reopen an individual submitted grade after the grading window closes? Reopening and correction currently require an open window. If Payroll approves after-close corrections, confirm the correction deadline and how Payroll ends the exception.
- [ ] Is there an approval step?
- [ ] Dashboard metrics? Email reminders are in scope. Confirm recipients, triggers and schedule.
- [ ] Confirm grading export format, columns and included grade statuses. Built as a proposal: Excel (.xlsx); EID, Employee Name, Manager (whoever submitted the grade), Quarter, Grade, Not Payable Reason, Submitted On (Asia/Kolkata date); submitted grades only.

## Data
- [ ] Excel import: insert/update, update-only, or replacement?
- [ ] What if an employee is missing from a later workbook?
- [ ] How is manager identity matched?
- [ ] Salary history fields/source?
- [ ] EID uniqueness and immutability?
- [ ] Retention/deletion requirements?

## Technical
- [ ] Is company SSO/OIDC available?
- [ ] Hosting environment and deployment standards?
- [ ] Backup, audit and logging requirements?
- [ ] Who can view salary details, policies, calculations and exports?

## Authentication and sessions (see AUTH_PLAN.md)
- [ ] Which IdP/protocol (OIDC or SAML)? If none, is local-password login acceptable?
- [ ] Are users provisioned manually, by import, or just-in-time from the IdP?
- [ ] Idle and absolute session timeouts? (proposed 30 min / 8 h)
- [ ] Allow several concurrent sessions per user?
- [ ] Is MFA mandatory, and for which roles? Does the IdP enforce it?
- [ ] Lockout/rate-limit thresholds and how locked accounts are unlocked?
- [ ] Is IdP single logout required, or only local logout?
- [ ] Will frontend and API be served from the same site (domain)?
- [ ] Retention for sessions and login audit records?
- [ ] How does a portal user map to an employee record (for manager scope)?
- [ ] Role-to-permission matrix (blocks permission wiring)?
