# Suggested Implementation Order

## Stage 0: Foundation
Project layout, dependency lockfiles, lint/type checks, tests, safe environment config, health endpoint, structured redacted logging.

## Stage 1: Identity and access
Approved authentication, role/permission model, backend permission checks, manager identity mapping and allowed/denied tests.

## Stage 2: Employee master and Excel import
Employee model/migration; preview, row validation, duplicate handling, transactional commit, import audit and malformed/oversized file tests.

## Stage 3: Quarterly grading
Quarter configuration/windows, manager-scoped employee list, grade submission, Not Payable reason, history and cross-manager denial tests. Implement locking/corrections only after policy decision.

## Stage 4: Salary history
Confirm fields/source, store/import history, apply read permissions and build history view.

## Stage 5: Policy and calculation engine
Obtain approved policy. Implement a pure, unit-testable calculation service using Decimal/Numeric; save policy version, inputs, outputs and audit history.

## Stage 6: Dashboard, reminders and reports
Metrics derived from real persisted data, scheduled reminders with delivery logs, authorized reports and safe exports.

## Stage 7: Release hardening and launch readiness
- Authorization/IDOR tests, upload tests, dependency scans, security review, backups/restore test, migration/deployment validation and user acceptance testing.
- Launch prerequisites:
  1. Connect and verify custom domain.
  2. Install application favicon.
  3. Remove any "Made with AI" labels, generator badges, or template footprints.
  4. Implement Privacy Policy page.
  5. Implement Terms and Conditions page.
  6. Make no mistakes and follow Krishanu belts.
