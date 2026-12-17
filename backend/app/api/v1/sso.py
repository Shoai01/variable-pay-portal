from uuid import UUID

from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.api.v1.auth import _set_cookie, require_csrf
from app.api.v1.users import require_admin
from app.core.config import Settings, get_settings
from app.core.errors import BadRequestError, ForbiddenError
from app.db.models import User
from app.services import oidc, sso_service
from app.services.auth_service import create_session

router = APIRouter(prefix="/auth/sso", tags=["auth"])


class Approval(BaseModel):
    user_id: int = Field(gt=0)
    work_identity: str = Field(min_length=1, max_length=255)


class Start(BaseModel):
    invitation: str | None = Field(default=None, min_length=1, max_length=128)


def enabled(
    provider: oidc.ProviderName, settings: Settings = Depends(get_settings)
) -> oidc.Provider:
    config = oidc.configured(settings, provider)
    if not config:
        raise ForbiddenError(sso_service.DENIED)
    return config


@router.get("/providers")
def providers(settings: Settings = Depends(get_settings)) -> dict[str, bool]:
    return {name: oidc.configured(settings, name) is not None for name in ("google", "microsoft")}


@router.post("/{provider}/invitations", dependencies=[Depends(require_csrf)], status_code=201)
def invitation(
    body: Approval,
    config: oidc.Provider = Depends(enabled),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict[str, str]:
    identity = body.work_identity.strip()
    if not identity:
        raise BadRequestError("An approved directory identifier is required.")
    if config.name == "microsoft":
        try:
            identity = str(UUID(identity))
        except ValueError:
            raise BadRequestError("Enter the approved Entra object ID.") from None
    token = sso_service.invite(db, config, body.user_id, admin.id, identity, settings)
    return {"invitation": token}


def flow_cookie(settings: Settings) -> str:
    return "__Host-vp_oidc" if settings.cookie_secure else "vp_oidc"


@router.post("/{provider}/start")
def start(
    body: Start,
    response: Response,
    config: oidc.Provider = Depends(enabled),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict[str, str]:
    url, browser = sso_service.start(db, config, body.invitation)
    response.set_cookie(
        flow_cookie(settings),
        browser,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        max_age=600,
        path="/",
    )
    return {"authorization_url": url}


@router.get("/{provider}/callback")
def callback(
    request: Request,
    config: oidc.Provider = Depends(enabled),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> RedirectResponse:
    browser = request.cookies.get(flow_cookie(settings))
    query = request.query_params
    frontend_url = settings.frontend_base_url.rstrip("/") + "/"
    try:
        if (
            not browser
            or "error" in query
            or any(
                len(query.getlist(key)) != 1 or not 0 < len(query[key]) <= limit
                for key, limit in (("state", 128), ("code", 8192))
            )
        ):
            raise ForbiddenError(sso_service.DENIED)
        user = sso_service.finish(db, config, browser, query["state"], query["code"])
        _, token = create_session(
            db,
            user,
            settings,
            auth_method=config.name,
            ip=request.client.host if request.client else None,
            ua=request.headers.get("user-agent"),
        )
        response = RedirectResponse(frontend_url, status_code=303)
        _set_cookie(response, token, settings)
    except ForbiddenError:
        db.rollback()
        response = RedirectResponse(frontend_url + "?sso=failed", status_code=303)
    response.delete_cookie(
        flow_cookie(settings),
        path="/",
        secure=settings.cookie_secure,
        httponly=True,
        samesite=settings.cookie_samesite,
    )
    return response
