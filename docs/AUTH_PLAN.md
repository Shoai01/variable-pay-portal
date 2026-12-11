# Authentication and Session Plan (Stage 1)

Implementation update: the grading release supports local passwords alongside Manager-only Google and Microsoft OIDC. See the [configuration and account-link procedure](MANAGER_SSO.md) for implemented behavior. The original proposal follows.

Status: proposal for review. Nothing here is implemented. Values marked **(confirm)** are proposed
defaults, not approved policy; they are tracked in `OPEN_QUESTIONS.md`.

## Goal
Authenticate portal users, keep a secure revocable session, and give every endpoint a
deny-by-default way to ask "who is this and what may they do". Authorization rules for
employees, salary and grades are built on top of this in later stages.

## Key decision: server-side sessions, not JWT access tokens
The browser holds one opaque, random session ID in an HttpOnly cookie. All state lives in
PostgreSQL. Reasons:

- **Logout and revocation are immediate.** Deleting or revoking the row ends the session. A
  "token blacklist" is only needed to patch a weakness of stateless JWTs; with sessions the
  revoked row *is* the blacklist, and there is no list that can be forgotten or lag behind.
- **Deactivating a user, changing a role or resetting a password** takes effect on the next
  request, because the user and session are read on every request.
- **No token in JavaScript.** Nothing in `localStorage`/`sessionStorage`, so XSS cannot copy a
  long-lived credential.
- Fits the app: one browser frontend, one API, one database, internal users, low traffic.

JWTs are still used where a standard requires them: the OIDC `id_token` is validated once at
login and then discarded. If a non-browser client ever needs bearer tokens, add short-lived access
tokens plus a revocation table at that point. It is not needed now.

## Identity providers
One `AuthProvider` interface, two implementations. The session layer is identical for both.

1. **OIDC (preferred)** via a maintained library (Authlib). Authorization Code flow with PKCE,
   `state` and `nonce`, issuer/audience/signature/expiry validation. The user is matched by the
   stable `(issuer, subject)` pair stored in `external_identities`, never by email alone.
   No auto-provisioning: a user must already exist and be active in `users` (**confirm**).
2. **Local password (fallback)**, enabled only by `AUTH_PROVIDER=local`, and only if SSO is not
   available. Argon2id through `argon2-cffi`; no custom crypto.

Which one is used depends on the open question "Is company SSO/OIDC available?". Build the
session core first; it does not depend on the answer.

## Session design
| Item | Design |
|---|---|
| Session ID | 256-bit value from `secrets.token_urlsafe(32)`, sent as a cookie |
| Storage | Only `SHA-256(session_id)` is stored, so a database leak does not yield usable sessions |
| Cookie | `HttpOnly`, `Secure` (off only when `APP_ENV=development`), `SameSite=Lax`, `Path=/`, no `Domain`; name `__Host-vp_session` when Secure |
| Fixation | A new session ID is issued on login, on MFA step-up and on password/role change; the old row is revoked |
| Idle timeout | 30 minutes **(confirm)**; `last_seen_at` is refreshed at most once a minute to avoid a write on every request |
| Absolute timeout | 8 hours **(confirm)**; not extended by activity |
| Concurrency | Multiple sessions allowed **(confirm)**; users can list and revoke their own |
| Revocation triggers | logout, expiry, user deactivated, password changed/reset, role or permission changed, admin "revoke all sessions", suspected misuse |
| Clean-up | A scheduled job deletes sessions expired or revoked more than N days ago (retention **confirm**) |

### CSRF
Cookie auth requires CSRF protection. Three layers:
1. `SameSite=Lax` cookie.
2. Per-session CSRF token returned by `GET /auth/session` and required in the `X-CSRF-Token`
   header on every `POST/PUT/PATCH/DELETE`, compared in constant time.
3. `Origin` (or `Referer`) must match `ALLOWED_ORIGINS` on unsafe methods.

CORS stays an explicit origin list with `allow_credentials=True`; never `*` with credentials.

### Deployment constraint
The frontend and API must be **same-site** (for example `portal.company.com` and
`portal.company.com/api`, or two subdomains). Cross-site hosting would force `SameSite=None` and
weakens the CSRF model. Hosting is an open question; flag it early.

## Data model (Alembic migration; nothing created at startup)
- `auth_sessions`: `id` (uuid), `user_id` FK, `token_hash` (unique), `csrf_token`, `created_at`,
  `last_seen_at`, `idle_expires_at`, `absolute_expires_at`, `revoked_at`, `revoked_reason`,
  `auth_method`, `mfa_verified_at`, `user_agent` (truncated), `ip_address`.
  Index on `user_id` and on expiry columns.
- `external_identities`: `issuer`, `subject` (unique together), `user_id`. OIDC only.
- `user_credentials`: `user_id` PK, `password_hash`, `password_changed_at`, `must_change_password`,
  `failed_attempts`, `locked_until`. Local provider only.
- `user_mfa_totp`: `user_id`, encrypted secret, `confirmed_at`, recovery-code hashes. Phase 3.
- `auth_throttle`: counters keyed by (IP, username hash) for rate limiting. Postgres-backed so it
  works across several workers without adding Redis; revisit if Redis is approved.
- Existing `users` table is reused. `audit_logs` receives all auth events.

## API (under `/api/v1/auth`)
| Method and path | Purpose |
|---|---|
| `GET /login` | OIDC: create state/nonce/PKCE, redirect to IdP |
| `GET /callback` | OIDC: validate, match user, create session, redirect to app |
| `POST /login` | Local: username + password, creates session |
| `POST /logout` | Revoke current session, clear cookie |
| `GET /session` | Current user, role, permissions, CSRF token, expiry times; 401 if none |
| `GET /sessions`, `DELETE /sessions/{id}` | List and revoke own sessions (object scope checked) |
| `POST /password/change` | Local only; revokes the user's other sessions |
| `POST /users/{id}/sessions/revoke` | Admin revoke-all, needs `users.manage` permission |

Redirect targets after login are validated against an allow-list (no open redirect).
OIDC RP-initiated logout at the IdP is optional and depends on the IdP **(confirm)**.

## Request handling (FastAPI dependencies; routers stay thin)
1. `get_current_session`: read cookie, hash, load row joined to the user, reject if missing,
   revoked, expired, or user inactive. Slide the idle window.
2. `get_current_user`: returns an immutable principal (id, role, permissions, session id).
3. `require_permission("employees.read")`: deny by default; 401 when unauthenticated, 403 when
   authenticated but not allowed. Object-level checks (a manager's own employees) live in services.
4. `require_csrf` on unsafe methods.

The client never supplies a role or manager scope. Code lives in `app/services/auth/`, a thin
`api/v1/auth.py`, and `core/security.py` for hashing and cookie helpers.

## Local-password rules (only if SSO is unavailable)
- Argon2id with library-recommended parameters; rehash on login when parameters change.
- Minimum length 12, no composition rules, block a small common-password list.
- Login always returns the same generic error and takes similar time for unknown users (verify
  against a dummy hash).
- Rate limit per IP and per username; temporary lockout with growing delay (**confirm** thresholds),
  not permanent lockout, to avoid denial of service against real users.
- Password reset: admin-issued one-time token with short expiry until an email provider is
  approved. No self-service reset by email before that.
- MFA (TOTP) required for Admin and Payroll, where supported (**confirm** scope). With OIDC, MFA is
  enforced by the IdP and the session records `auth_method`.

## Roles and permissions
`users.role` holds the coarse role (Admin, Payroll, Manager). Permission codes are separate
(`employees.read`, `salary.read`, `grades.submit`, `policy.edit`, `calculations.run`,
`exports.run`, `users.manage`, `audit.read`). The **role-to-permission matrix is an open
question** and must not be assumed; until it is answered the matrix is empty, so everything is
denied except `GET /auth/session` and logout. Admin does not imply salary access.
Manager scope needs a link between a portal user and an employee record (open question).

## Audit and logging
Audit: login success and failure, logout, session revoked (with reason), lockout, password change
or reset, MFA enrolment, role/permission change. Never log passwords, session IDs, CSRF tokens,
OIDC codes or tokens. Failed logins log a hash of the username, not the raw value. All events carry
the request ID.

## Frontend (`frontend/src/lib/auth` and `features/users`)
- `credentials: 'include'` on API calls; CSRF token held in memory only and re-fetched via
  `GET /auth/session` on page load.
- Auth context with explicit loading, unauthenticated, authenticated and error states.
- 401 sends the user to login; 403 shows an access-denied page. Route guards are convenience only.
- Idle warning shortly before expiry; logout in one tab signs out others (`BroadcastChannel`).
- Accessible login form (labels, error association, focus management). No tokens in browser storage.

## Configuration (placeholders in `.env.example`, validated in `Settings`)
`AUTH_PROVIDER`, `SESSION_IDLE_MINUTES`, `SESSION_ABSOLUTE_HOURS`, `SESSION_COOKIE_NAME`,
`OIDC_ISSUER_URL`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_REDIRECT_URI`,
`SESSION_SECRET` (HMAC key for CSRF/state values). Startup fails in production if the cookie
would not be `Secure`, the provider is unset, or secrets are missing.

## Delivery phases
1. **Session core, no identity provider yet.** Migration for `auth_sessions`, session service,
   cookie and CSRF handling, `/auth/session`, `/auth/logout`, dependencies, audit events, tests.
   Tests create sessions directly through the service.
2. **Identity provider.** OIDC if available (callback, identity matching), otherwise local password
   login with throttling and lockout. Frontend login flow and auth context.
3. **Hardening.** TOTP MFA (local only), own-session list and revoke, admin revoke-all, expired
   session purge job, idle warning and cross-tab logout.
4. **Permission matrix** once confirmed, then wire `require_permission` into the employee,
   grading and salary routes as those stages are built.

## Acceptance criteria
- A session cookie is `HttpOnly`, `Secure` (outside development) and `SameSite`; the raw session ID
  is never stored or logged.
- After logout, the old cookie gets 401 on the next request; the same holds after expiry,
  user deactivation, and admin revoke.
- The session ID changes at login; a pre-login ID is never accepted afterwards.
- Idle and absolute timeouts are enforced server-side and tested with a controllable clock.
- State-changing requests without a valid CSRF token or allowed `Origin` are rejected.
- Unauthenticated gets 401, authenticated-but-forbidden gets 403, for every protected route, with
  allowed and denied tests for each role. Users cannot read or revoke another user's session.
- Login errors do not reveal whether an account exists; rate limiting and lockout are tested.
- Auth events appear in the audit log without secrets.
- No auth schema change happens at app startup; the migration upgrades and downgrades cleanly.

## Security impact
Introduces the credential boundary for the whole portal. Main risks and mitigations: session
theft (HttpOnly, Secure, hashed storage, short idle timeout), CSRF (token plus Origin plus SameSite),
fixation (rotation), credential stuffing (throttling, generic errors, MFA), privilege drift
(permissions read per request, deny by default), and log leakage (redaction, tests). Needs a
security review before production use; this plan is not a certification.

## Files likely to change
New: `app/core/security.py`, `app/services/auth/`, `app/api/v1/auth.py`, `app/schemas/auth.py`,
`app/db/models/auth_session.py` (and the others above), an Alembic revision, tests under
`app/tests/unit` and `app/tests/integration`, `frontend/src/lib/auth/`.
Modified: `app/core/config.py`, `app/main.py` (CORS credentials, router), `.env.example`,
`backend/README.md`, `docs/OPEN_QUESTIONS.md`.

## Assumptions
- Internal users only, browser access, same-site hosting, HTTPS in staging and production.
- PostgreSQL is the only required infrastructure (no Redis, no email provider yet).
- Users are created by an admin or an import, not by self-registration.
