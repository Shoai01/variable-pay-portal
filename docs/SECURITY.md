# Security Baseline (Not a Certification)

Employee identifiers, employment dates, manager assignments, grades, salary history, payout inputs/results and audit records are sensitive business data.

## Identity
- Prefer company-approved OIDC/SAML/SSO if available.
- If local passwords are unavoidable, use a maintained strong password-hashing library; never store plaintext or reversible passwords.
- Use secure session/token lifecycle and revocation. For cookie sessions evaluate HttpOnly, Secure, SameSite and CSRF protection.
- Require MFA for privileged users where supported; rate-limit login/recovery endpoints.
- Do not implement custom cryptography.

## Authorization
- Enforce permissions server-side on every endpoint and record.
- Deny by default and apply least privilege.
- Managers may access only currently authorized employees.
- Test IDOR and both allowed/denied cases for every role.
- Separate permissions for employee data, salary data, policy editing, calculation execution, exports and user administration.

## Application/API
- Strict input schemas and sensible length/range limits.
- ORM/parameterized queries.
- Explicit CORS origins; never wildcard origins with credentials.
- HTTPS, security headers, request-size/time limits, rate limits for sensitive/expensive endpoints.
- Safe client errors; no stack traces or database details.
- Dependency scanning and static analysis in CI.
- CSRF protection for cookie-based auth; safe output encoding.

## Excel
- Allow only expected formats; limit size and row count.
- Treat filename, MIME type and every cell as untrusted.
- Never execute macros or formulas. Validate headers, dates, EIDs, grades, duplicate IDs and manager references.
- Preview proposed inserts/updates and row-level errors before commit.
- Commit atomically; audit uploader, file hash, counts and outcome.
- Do not overwrite grades or salary history during employee imports.
- Sanitize formula-leading values in generated CSV/Excel exports.

## Secrets, logs and data
- Use environment variables/secrets manager; never commit `.env`.
- Redact sensitive values from logs.
- Use Decimal/Numeric for money.
- Preserve policy version and inputs for reproducible calculations.
- Keep audit logs append-oriented and protected from ordinary user modification.
- Define retention/deletion rules.
- Separate dev/test/staging/prod; least-privilege DB credentials; encrypted backups and tested restores.
- Production requires review, tests, deployment hardening and security assessment.
