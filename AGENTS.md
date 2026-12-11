# Instructions for AI Coding Agents

## Mission
Build a secure, maintainable, professional Variable Pay Portal. Optimize for correctness, auditability, accessibility and clarity, not code volume.

## Read first
Read `docs/PRODUCT_REQUIREMENTS.md`, `docs/ARCHITECTURE.md`, `docs/SECURITY.md`, `docs/UI_DESIGN_SYSTEM.md`, `docs/DEVELOPMENT_WORKFLOW.md`, and `docs/OPEN_QUESTIONS.md`.

For the last verified project state and work in progress, read `docs/SESSION_HANDOFF.md` and refresh its snapshot with `git status --short --branch` and `git log -5 --oneline`.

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
15. Anti-vibe-coding and UI integrity:
    - Never use purple gradients or unnecessary gradients.
    - Never use pill-shaped buttons (use standard functional button radii).
    - Never use fake reviews, fake metrics, or fake customer counters.
    - No vague hero text; use clear, operational headings.
    - No emoji icons; use one maintained functional SVG icon set.
    - No em dashes in copy or UI text.
    - No over-the-top scroll animation, cursor animation, or needless motion.
    - Never use AI slop photos or AI slop copy.
16. Launch criteria (do not launch without all of these met):
    - Connect a verified custom domain.
    - Add a professional site favicon.
    - Remove all "Made with AI", template, or generator tags and indicators.
    - Include a dedicated Privacy Policy page.
    - Include a dedicated Terms and Conditions page.
    - Make no mistakes and follow Krishanu belts.
17. Before coding, state goal, files likely to change, assumptions, security impact and acceptance criteria.
18. Before declaring done, report tests/checks actually run and list limitations. Never claim production readiness without review.

## Required task workflow
Understand -> identify unknowns -> propose a small change -> implement -> add tests/migration/docs -> run checks -> summarize changes and unresolved questions.
