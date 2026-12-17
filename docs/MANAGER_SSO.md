# Manager sign-in with Google and Microsoft

Password login remains available to all existing roles during this phase. Each SSO provider starts disabled. The login page reads `GET /api/v1/auth/sso/providers` for availability. The API independently checks configuration and account eligibility on every sign-in.

## Configure the real providers

1. Register a confidential web application in Google Workspace and a single-tenant web application in Microsoft Entra ID. Register the exact HTTPS callback for each enabled provider, using the external API origin. For the default API prefix the paths are:
   - Google: `/api/v1/auth/sso/google/callback`
   - Microsoft: `/api/v1/auth/sso/microsoft/callback`
2. Set `SSO_CALLBACK_ORIGIN` to the public API origin without a path or trailing slash. Set `FRONTEND_BASE_URL` to the portal URL, including its base path. For a same-origin deployment under `/variable-pay`, prepend `/variable-pay` to the registered callback paths above. Configure the portal origin in `ALLOWED_ORIGINS` when origins differ. For different sites, use the existing `COOKIE_CROSS_SITE=true` setting. Prefer a same-site deployment so browser third-party cookie policies allow session requests.
3. For Google, set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_WORKSPACE_DOMAIN` and `GOOGLE_SSO_ENABLED=true`. The signed hosted-domain claim must equal the approved Workspace domain. [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect)
4. For Microsoft, set `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `MICROSOFT_TENANT_ID` (directory GUID) and `MICROSOFT_SSO_ENABLED=true`. The API uses tenant-specific v2 endpoints and validates the signed tenant ID. [Microsoft ID token claims](https://learn.microsoft.com/en-us/entra/identity-platform/id-token-claims-reference)
5. Use the staging or production environment with HTTPS, backend secret storage and `SSO_LOCAL_MOCK=false`. Exclude callback query strings, request bodies, cookies and token responses from proxy logs and tracing. Permit outbound HTTPS to the configured providers' token and public signing-key endpoints. Install backend requirements, deploy the frontend, and apply Alembic through SSO revision `b3c7d8e9f0a1` before enabling a provider. This revision follows reminder revision `a2b6c7d8e9f0`.

## Approve the first sign-in

1. An Admin pre-creates or selects the existing active Manager in the portal. Confirm the portal user ID and obtain the work identity independently from the approved directory. For Google use the account's stable Google subject ID. For Microsoft use the user's object ID in the approved tenant. Verify the directory record belongs to the intended manager.
2. With an Admin session, send a JSON `POST /api/v1/auth/sso/{provider}/invitations` with the session's `X-CSRF-Token` header. Use lowercase `google` or `microsoft`. Example body for a synthetic Google identity:

   ```json
   {"user_id": 42, "work_identity": "local-google-manager"}
   ```

3. Deliver the returned `invitation` code privately to the intended Manager using an approved channel. The database stores its hash, issuer, intended directory identifier, approving Admin, target account and expiry. Codes use the existing `ACTIVATION_TOKEN_HOURS` lifetime, default 72 hours. The Manager opens **Link a work account for the first time**, pastes the code and selects the approved provider.
4. The callback verifies the authorization response and directory identity, then consumes the invitation, stores the unique issuer and subject, and creates a fresh portal session in one database transaction. On repeat sign-in, select the same provider with the invitation field empty. To link the other provider, the Admin issues another invitation for that provider and the same portal user ID.

The browser starts an exchange with a JSON `POST /api/v1/auth/sso/{provider}/start`. The API binds a ten-minute, single-use state to a random HttpOnly browser cookie. It uses S256 PKCE, verifies the RS256 ID token with provider keys and checks issuer, audience, expiry, nonce and the provider restriction. The portal receives its usual session cookie and fetches its CSRF token from `/api/v1/auth/session`. Assignment and grading queries continue to use the existing portal user ID. The database records invitation creation and successful linking in the audit log.

## Exercise both providers locally

Use a disposable database and bind the local frontend and API to loopback. Start the API at `http://localhost:8000` and open `http://localhost:5173/variable-pay/`. Use the same host spelling for the browser and API. Install the backend requirements and run the simulator in a separate terminal from `backend/` with `python -m app.tests.mock_oidc`. It binds to 127.0.0.1:8765 and generates an ephemeral signing key.

Set the following backend environment values, then restart the API:

```dotenv
APP_ENV=development
SSO_LOCAL_MOCK=true
SSO_CALLBACK_ORIGIN=http://localhost:5173
FRONTEND_BASE_URL=http://localhost:5173/variable-pay
ALLOWED_ORIGINS=http://localhost:5173
GOOGLE_SSO_ENABLED=true
GOOGLE_WORKSPACE_DOMAIN=example.test
MICROSOFT_SSO_ENABLED=true
MICROSOFT_TENANT_ID=10000000-0000-4000-8000-000000000001
```

The simulator uses only its built-in demo client credentials. Approve Google identity `local-google-manager` and Microsoft object ID `20000000-0000-4000-8000-000000000001` against the same test Manager. Complete each login, inspect assigned employees, sign out, and repeat without a code. Mock identities use separate issuers from live registrations. The simulated provider signs in its synthetic account automatically.

For automated verification run `python -m pytest app/tests/integration/test_sso.py` from `backend/`. IT still needs to supply live credentials, approved Workspace domain, Entra tenant, registered HTTPS callbacks and directory-backed test accounts for staging acceptance.
