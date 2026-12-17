from datetime import UTC, date, datetime, timedelta
from functools import partial

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import get_settings
from app.core.security import hash_password
from app.db.base import Base
from app.db.models import Employee, ExternalIdentity, LinkInvitation, User, UserCredential
from app.main import create_app
from app.services import oidc
from app.tests import mock_oidc
from app.tests.conftest import make_settings

SSO = "/api/v1/auth/sso"
AUTH = "/api/v1/auth"
ORIGIN = "http://localhost:8000"


@pytest.fixture
def portal(monkeypatch):
    settings = make_settings(
        sso_local_mock=True,
        google_sso_enabled=True,
        microsoft_sso_enabled=True,
        google_workspace_domain="example.test",
        microsoft_tenant_id=mock_oidc.TENANT,
        sso_callback_origin=ORIGIN,
    )
    app = create_app(settings)
    app.dependency_overrides[get_settings] = lambda: settings
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    app.state.db_session_factory = sessionmaker(engine)
    with Session(engine) as db:
        for idx, role in enumerate(["Admin", "Manager", "Manager"], 1):
            db.add(
                User(
                    id=idx,
                    username=f"user{idx}",
                    email=f"u{idx}@example.test",
                    full_name=role,
                    role=role,
                    is_active=True,
                )
            )
            db.flush()
            if idx == 1:
                db.add(UserCredential(user_id=1, password_hash=hash_password("test-password")))
            else:
                db.add(
                    Employee(
                        eid=f"E{idx}",
                        employee_name="Test",
                        manager_id=idx,
                        joining_date=date(2026, 1, 1),
                    )
                )
        db.commit()
    provider = TestClient(mock_oidc.app, base_url=oidc.MOCK_ORIGIN)
    # Only replace the network transport. Both OAuth clients and signature checks run normally.
    monkeypatch.setattr(
        oidc, "OAuth2Client", partial(oidc.OAuth2Client, transport=provider._transport)
    )
    monkeypatch.setattr(oidc.httpx, "get", lambda url, timeout: provider.get(url))
    admin = TestClient(app, base_url=ORIGIN)
    login = admin.post(AUTH + "/login", json={"username": "user1", "password": "test-password"})
    admin.headers["X-CSRF-Token"] = login.json()["csrf_token"]
    yield TestClient(app, base_url=ORIGIN, follow_redirects=False), provider, admin, engine
    engine.dispose()


def approve(admin, name, user_id=2, identity=None):
    approved = identity or (mock_oidc.OBJECT_ID if name == "microsoft" else "local-google-manager")
    result = admin.post(
        f"{SSO}/{name}/invitations", json={"user_id": user_id, "work_identity": approved}
    )
    assert result.status_code == 201
    return result.json()["invitation"]


def authorization(client, provider, name, invitation=None):
    start = client.post(f"{SSO}/{name}/start", json={"invitation": invitation})
    url = start.json()["authorization_url"]
    assert "code_challenge_method=S256" in url
    result = provider.get(url, follow_redirects=False)
    assert result.status_code == 303
    return result.headers["location"]


def signed_in(client, callback):
    result = client.get(callback)
    assert result.status_code == 303
    assert result.headers["location"] == "http://localhost:5173/variable-pay/"
    session = client.get(AUTH + "/session")
    assert session.status_code == 200
    return session.json()


def denied(client, callback):
    response = client.get(callback)
    assert response.status_code == 303
    assert response.headers["location"].endswith("/?sso=failed")
    assert "vp_session" not in response.cookies


def logout(client, session):
    assert client.post(AUTH + "/logout").status_code == 403
    assert (
        client.post(AUTH + "/logout", headers={"X-CSRF-Token": session["csrf_token"]}).status_code
        == 200
    )


def test_both_identities_link_then_repeat(portal):
    client, provider, admin, engine = portal
    for name in ("google", "microsoft"):
        invitation = approve(admin, name)
        callback = authorization(client, provider, name, invitation)
        session = signed_in(client, callback)
        assert session["user"]["id"] == 2
        logout(client, session)
        denied(client, callback)
        denied(client, authorization(client, provider, name, invitation))
        session = signed_in(client, authorization(client, provider, name))
        logout(client, session)
    with Session(engine) as db:
        assert len(db.scalars(select(ExternalIdentity)).all()) == 2


def test_sso_managers_employee_scope(portal):
    client, provider, admin, _ = portal
    for user_id, name in [(2, "google"), (3, "microsoft")]:
        session = signed_in(
            client, authorization(client, provider, name, approve(admin, name, user_id))
        )
        assert [r["eid"] for r in client.get("/api/v1/employees").json()["items"]] == [
            f"E{user_id}"
        ]
        assert (
            client.post(
                f"{SSO}/{name}/invitations",
                headers={"X-CSRF-Token": session["csrf_token"]},
                json={"user_id": 2, "work_identity": "other"},
            ).status_code
            == 403
        )
        logout(client, session)


@pytest.mark.parametrize(
    "name,changes",
    [
        ("google", {"nonce": "wrong"}),
        ("google", {"aud": "wrong"}),
        ("google", {"iss": "wrong"}),
        ("google", {"exp": 1}),
        ("google", {"hd": "other.test"}),
        ("microsoft", {"tid": "other"}),
        ("google", {"sub": "different"}),
        ("microsoft", {"oid": mock_oidc.TENANT}),
    ],
)
def test_invalid_claim(portal, monkeypatch, name, changes):
    client, provider, admin, _ = portal
    original = mock_oidc.claims
    monkeypatch.setattr(mock_oidc, "claims", lambda *args: original(*args) | changes)
    denied(client, authorization(client, provider, name, approve(admin, name)))
    assert client.get(AUTH + "/session").status_code == 401


@pytest.mark.parametrize(
    "case",
    [
        "expired",
        "unprovisioned",
        "wrong-provider",
        "inactive",
        "Payroll",
        "Admin",
        "state",
        "browser",
        "signature",
        "error",
    ],
)
def test_denials(portal, case, monkeypatch):
    client, provider, admin, engine = portal
    invitation = approve(admin, "google")
    with Session(engine) as db:
        if case == "expired":
            db.scalar(select(LinkInvitation)).expires_at = datetime.now(UTC) - timedelta(seconds=1)
        if case in {"Payroll", "Admin"}:
            db.get(User, 2).role = case
        if case == "inactive":
            db.get(User, 2).is_active = False
        db.commit()
    name = "microsoft" if case == "wrong-provider" else "google"
    callback = authorization(
        client, provider, name, None if case == "unprovisioned" else invitation
    )
    if case == "state":
        callback = callback.replace("state=", "state=invalid")
    if case == "browser":
        client.cookies.clear()
    if case == "signature":
        alternate = mock_oidc.RSAKey.generate_key(2048, parameters={"kid": "local"})
        monkeypatch.setattr(
            oidc.httpx,
            "get",
            lambda url, timeout: oidc.httpx.Response(
                200,
                json={"keys": [alternate.as_dict(private=False)]},
                request=oidc.httpx.Request("GET", url),
            ),
        )
    if case == "error":
        callback += "&error=access_denied"
    denied(client, callback)
    assert client.get(AUTH + "/session").status_code == 401


def test_provider_readiness():
    settings = make_settings(
        google_sso_enabled=True,
        google_workspace_domain="example.test",
        sso_callback_origin="https://portal.example.test",
    )
    assert oidc.configured(settings, "google") is None
    assert oidc.configured(settings, "microsoft") is None
    settings.google_client_id = "portal"
    settings.google_client_secret = oidc.SecretStr("test-secret")
    assert oidc.configured(settings, "google").callback == (
        "https://portal.example.test/api/v1/auth/sso/google/callback"
    )
    settings.frontend_base_url = "https://portal.example.test/variable-pay"
    assert oidc.configured(settings, "google").callback == (
        "https://portal.example.test/variable-pay/api/v1/auth/sso/google/callback"
    )
    settings.sso_local_mock = True
    settings.app_env = "production"
    assert oidc.configured(settings, "google") is None


def test_changed_role_ends_sso_access(portal):
    client, provider, admin, engine = portal
    signed_in(client, authorization(client, provider, "google", approve(admin, "google")))
    with Session(engine) as db:
        db.get(User, 2).role = "Admin"
        db.commit()
    assert client.get(AUTH + "/session").status_code == 401
    denied(client, authorization(client, provider, "google"))
