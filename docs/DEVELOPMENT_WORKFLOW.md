# Coding-Agent Workflow

## One vertical slice per task
Do not ask the agent to build the entire portal at once. A slice includes UI/API/data, authorization, validation, tests and documentation.

## Before coding
1. Summarize expected behavior.
2. Identify files/modules likely to change.
3. State assumptions and open business questions.
4. Identify security/privacy impact.
5. Propose acceptance criteria.

Ask before deciding anything that changes money, permissions, retention or workflow semantics. For non-blocking uncertainty, use a configurable placeholder labelled unapproved.

## During coding
Follow existing patterns. Use migrations for schema changes. Add domain unit tests, API/database integration tests, permission-denial tests and frontend interaction tests. Update docs and `.env.example`. Avoid unrelated refactors.

## Checks
Run relevant formatter, linter, type checker, tests, dependency/security scan, frontend production build and migration validation. Do not claim checks passed unless actually run.

## Definition of done
Acceptance criteria met; server-side authorization enforced; validation/errors handled; tests run; migrations included; no secrets or real employee data committed; docs updated; limitations and open questions listed.
