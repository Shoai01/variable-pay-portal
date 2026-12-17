"""Trusted provider endpoints and authorization-code exchange. No provider tokens are persisted."""

import re
from dataclasses import dataclass
from typing import Literal
from urllib.parse import urlsplit
from uuid import UUID

import httpx
from authlib.integrations.httpx_client import OAuth2Client  # type: ignore[import-untyped]
from authlib.oidc.core import CodeIDToken  # type: ignore[import-untyped]
from joserfc import jwt
from joserfc.jwk import KeySet
from pydantic import SecretStr

from app.core.config import Settings
from app.db.models.sso import OidcFlow

ProviderName = Literal["google", "microsoft"]
MOCK_ORIGIN = "http://127.0.0.1:8765"


@dataclass(frozen=True)
class Provider:
    name: ProviderName
    issuer: str
    authorize: str
    token: str
    keys: str
    client_id: str
    secret: SecretStr
    restriction: str
    callback: str


def valid_origin(origin: str, local: bool, *, allow_base_path: bool = False) -> bool:
    try:
        url = urlsplit(origin)
        return bool(
            url.hostname
            and not url.username
            and not url.password
            and not (url.query or url.fragment)
            and (
                not url.path
                or (allow_base_path and re.fullmatch(r"(?:/[\w-]+)*/?", url.path, re.ASCII))
            )
            and (
                url.scheme == "https"
                or (local and url.scheme == "http" and url.hostname in {"localhost", "127.0.0.1"})
            )
        )
    except ValueError:
        return False


def configured(settings: Settings, name: ProviderName) -> Provider | None:
    mock = settings.sso_local_mock
    local = settings.app_env in {"development", "test"}
    if mock and not local:
        return None
    origin = settings.sso_callback_origin
    if not valid_origin(origin, mock) or not valid_origin(
        settings.frontend_base_url, local, allow_base_path=True
    ):
        return None
    if mock and any(
        urlsplit(url).hostname not in {"localhost", "127.0.0.1"}
        for url in (origin, settings.frontend_base_url)
    ):
        return None
    if name == "google":
        enabled = settings.google_sso_enabled
        restriction = settings.google_workspace_domain.strip().lower()
        if not re.fullmatch(r"[a-z0-9-]+(?:\.[a-z0-9-]+)+", restriction):
            return None
        client_id, secret = settings.google_client_id, settings.google_client_secret
        issuer = "https://accounts.google.com"
        authorize = issuer + "/o/oauth2/v2/auth"
        token = "https://oauth2.googleapis.com/token"  # noqa: S105 (endpoint URL)
        keys = "https://www.googleapis.com/oauth2/v3/certs"
    else:
        enabled = settings.microsoft_sso_enabled
        try:
            restriction = str(UUID(settings.microsoft_tenant_id))
        except ValueError:
            return None
        client_id, secret = settings.microsoft_client_id, settings.microsoft_client_secret
        tenant = f"https://login.microsoftonline.com/{restriction}"
        issuer = tenant + "/v2.0"
        authorize = tenant + "/oauth2/v2.0/authorize"
        token = tenant + "/oauth2/v2.0/token"
        keys = tenant + "/discovery/v2.0/keys"
    if mock:
        issuer = f"{MOCK_ORIGIN}/{name}"
        authorize, token, keys = (issuer + path for path in ("/authorize", "/token", "/keys"))
        client_id, secret = "local-portal", SecretStr("local-demo")
    if not (enabled and client_id.strip() and secret.get_secret_value().strip()):
        return None
    frontend = urlsplit(settings.frontend_base_url)
    frontend_origin = frontend._replace(path="").geturl()
    callback_base = settings.frontend_base_url.rstrip("/") if frontend_origin == origin else origin
    return Provider(
        name,
        issuer,
        authorize,
        token,
        keys,
        client_id,
        secret,
        restriction,
        f"{callback_base}{settings.api_prefix}/auth/sso/{name}/callback",
    )


def oauth_client(provider: Provider) -> OAuth2Client:
    return OAuth2Client(
        provider.client_id,
        provider.secret.get_secret_value(),
        redirect_uri=provider.callback,
        scope="openid profile",
        code_challenge_method="S256",
        token_endpoint_auth_method="client_secret_post",  # noqa: S106 (method name)
        timeout=8.0,
    )


def authorization_url(provider: Provider, state: str, flow: OidcFlow) -> str:
    with oauth_client(provider) as client:
        url, _ = client.create_authorization_url(
            provider.authorize,
            state=state,
            nonce=flow.nonce,
            code_verifier=flow.verifier,
        )
        return str(url)


def verified_identity(provider: Provider, flow: OidcFlow, code: str) -> tuple[str, str]:
    with oauth_client(provider) as client:
        tokens = client.fetch_token(
            provider.token, code=code, code_verifier=flow.verifier, grant_type="authorization_code"
        )
    response = httpx.get(provider.keys, timeout=8.0)
    response.raise_for_status()
    keys = KeySet.import_key_set(response.json())
    signed = jwt.decode(tokens["id_token"], keys, algorithms=["RS256"])
    claims = CodeIDToken(
        signed.claims,
        signed.header,
        {"iss": {"value": provider.issuer}, "aud": {"value": provider.client_id}},
        {
            "client_id": provider.client_id,
            "nonce": flow.nonce,
            "access_token": tokens["access_token"],
        },
    )
    claims.validate()
    subject = claims["sub"]
    if not isinstance(subject, str) or not 0 < len(subject) <= 255:
        raise ValueError("Invalid subject")
    if provider.name == "google":
        if claims.get("hd") != provider.restriction:
            raise ValueError("Invalid hosted domain")
        return subject, subject
    if claims.get("tid") != provider.restriction:
        raise ValueError("Invalid tenant")
    return subject, str(UUID(claims["oid"]))
