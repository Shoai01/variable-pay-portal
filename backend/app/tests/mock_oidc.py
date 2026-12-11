"""Loopback-only OIDC simulator for a disposable development portal. Run as a module."""

import secrets
import time
from threading import Lock
from urllib.parse import urlencode, urlsplit

import uvicorn
from authlib.oauth2.rfc7636 import create_s256_code_challenge
from fastapi import FastAPI, Form, HTTPException
from fastapi.responses import RedirectResponse
from joserfc import jwt
from joserfc.jwk import RSAKey

from app.services.oidc import MOCK_ORIGIN, ProviderName

TENANT = "10000000-0000-4000-8000-000000000001"
OBJECT_ID = "20000000-0000-4000-8000-000000000001"
app = FastAPI()
key = RSAKey.generate_key(2048, parameters={"kid": "local"})
codes: dict[str, tuple[float, str, str, str, str]] = {}
lock = Lock()


@app.get("/{provider}/keys")
def keys(provider: ProviderName):
    return {"keys": [key.as_dict(private=False)]}


@app.get("/{provider}/authorize")
def authorize(
    provider: ProviderName,
    client_id: str,
    redirect_uri: str,
    state: str,
    nonce: str,
    code_challenge: str,
    code_challenge_method: str,
    response_type: str,
):
    url = urlsplit(redirect_uri)
    if (
        url.scheme != "http"
        or url.hostname not in {"localhost", "127.0.0.1"}
        or url.path != f"/api/v1/auth/sso/{provider}/callback"
        or url.query
        or url.fragment
        or url.username
        or url.password
        or client_id != "local-portal"
        or response_type != "code"
        or code_challenge_method != "S256"
    ):
        raise HTTPException(400)
    code = secrets.token_urlsafe(32)
    now = time.monotonic()
    with lock:
        for expired in [k for k, v in codes.items() if v[0] <= now]:
            del codes[expired]
        codes[code] = (now + 60, provider, redirect_uri, nonce, code_challenge)
    return RedirectResponse(redirect_uri + "?" + urlencode({"state": state, "code": code}), 303)


def claims(provider, nonce):
    now = int(time.time())
    return {
        "iss": f"{MOCK_ORIGIN}/{provider}",
        "sub": f"local-{provider}-manager",
        "aud": "local-portal",
        "nonce": nonce,
        "iat": now,
        "exp": now + 120,
        **({"hd": "example.test"} if provider == "google" else {"tid": TENANT, "oid": OBJECT_ID}),
    }


@app.post("/{provider}/token")
def token(
    provider: ProviderName,
    code: str = Form(),
    client_id: str = Form(),
    client_secret: str = Form(),
    redirect_uri: str = Form(),
    code_verifier: str = Form(),
    grant_type: str = Form(),
):
    with lock:
        entry = codes.pop(code, None)
    if (
        not entry
        or entry[0] <= time.monotonic()
        or entry[1:3] != (provider, redirect_uri)
        or entry[4] != create_s256_code_challenge(code_verifier)
        or grant_type != "authorization_code"
        or client_id != "local-portal"
        or client_secret != "local-demo"
    ):
        raise HTTPException(400)
    signed = jwt.encode({"alg": "RS256", "kid": "local"}, claims(provider, entry[3]), key)
    return {"token_type": "Bearer", "access_token": secrets.token_urlsafe(32), "id_token": signed}


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8765, access_log=False)
