# Instructions for AI Coding Agents

## Mission
Build a secure, maintainable, professional Variable Pay Portal. Optimize for correctness, auditability, accessibility and clarity—not code volume.

## Read first
Read `docs/PRODUCT_REQUIREMENTS.md`, `docs/ARCHITECTURE.md`, `docs/SECURITY.md`, `docs/UI_DESIGN_SYSTEM.md`, `docs/DEVELOPMENT_WORKFLOW.md`, and `docs/OPEN_QUESTIONS.md`.

## Non-negotiable rules
1. Do not invent business rules. Record uncertainty in `docs/OPEN_QUESTIONS.md`.
2. Never hardcode unapproved payout percentages, salary bands, weighting, eligibility or proration.
3. Enforce authorization on the backend for every protected operation. Frontend guards are not security boundaries.
4. Deny access by default; use least privilege and verify object scope on every request.
5. Validate all inputs; use ORM/parameterized SQL; never concatenate untrusted input into SQL or shell commands.
6. Never commit secrets, real employee data, tokens or private keys. `.env` is ignored; `.env.example` contains placeholders only.
7. Use Alembic migrations. Do not create/alter production schemas automatically at app startup.
8. Add tests for business logic, permission boundaries and bug fixes.
9. Use Decimal/Numeric types for money and financial factors, never binary float for money.
10. Keep routers thin; put business rules in services/domain modules.
11. Do not expose stack traces, internal exception messages or sensitive data to clients/logs.
12. Treat Excel uploads as untrusted: enforce file/row limits, validate headers and rows, preview changes, commit transactionally, and audit the result.
13. Never let an employee import accidentally erase grades or salary history.
14. Use modern JavaScript (ES modules, `.js`/`.jsx`; no TypeScript) with ESLint and Prettier, reusable components, accessible controls and explicit loading/empty/error/success states.
15. Avoid generic AI UI: no fake metrics, unnecessary gradients, emoji icons, decorative cards or needless animation.
16. Before coding, state goal, files likely to change, assumptions, security impact and acceptance criteria.
17. Before declaring done, report tests/checks actually run and list limitations. Never claim production readiness without review.

## Required task workflow
Understand -> identify unknowns -> propose a small change -> implement -> add tests/migration/docs -> run checks -> summarize changes and unresolved questions.
