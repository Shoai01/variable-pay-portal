from collections.abc import Callable

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core.config import Settings, get_settings
from app.core.errors import ForbiddenError, UnauthorizedError
from app.db.models.auth import AuthSession
from app.db.models.user import User
from app.schemas.auth import LoginRequest, SessionResponse, UserSummary
from app.services.auth_service import (
    authenticate_user,
    create_session,
    get_active_session,
    revoke_session,
    validate_csrf,
)

router = APIRouter(prefix="/auth", tags=["auth"])


def _set_cookie(res: Response, token: str, settings: Settings) -> None:
    res.set_cookie(
        key=settings.session_cookie_name,
        value=token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path="/",
        max_age=settings.session_absolute_hours * 3600,
    )


def _clear_cookie(res: Response, settings: Settings) -> None:
    res.delete_cookie(
        key=settings.session_cookie_name,
        path="/",
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
    )


def get_current_session(
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> tuple[AuthSession, User]:
    token = request.cookies.get(settings.session_cookie_name)
    if not token:
        raise UnauthorizedError()
    active = get_active_session(db, token, settings)
    if not active:
        raise UnauthorizedError("Session expired or invalid.")
    return active


def get_current_user(
    session_and_user: tuple[AuthSession, User] = Depends(get_current_session),
) -> User:
    return session_and_user[1]


def require_csrf(
    request: Request,
    session_and_user: tuple[AuthSession, User] = Depends(get_current_session),
) -> None:
    if not validate_csrf(session_and_user[0], request.headers.get("X-CSRF-Token")):
        raise ForbiddenError("Invalid or missing CSRF token.")


def require_permission(permission: str) -> Callable[[User], User]:
    def dependency(user: User = Depends(get_current_user)) -> User:
        # Deny by default until role-permission matrix is finalized
        raise ForbiddenError(f"Action requires permission '{permission}'.")

    return dependency


@router.post("/login", response_model=SessionResponse)
def login(
    req: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> SessionResponse:
    ip = request.client.host if request.client else None
    user = authenticate_user(db, req.username, req.password, ip, settings)
    session, token = create_session(db, user, settings, ip=ip, ua=request.headers.get("user-agent"))
    _set_cookie(response, token, settings)
    return SessionResponse(
        user=UserSummary.model_validate(user),
        csrf_token=session.csrf_token,
        idle_expires_at=session.idle_expires_at,
        absolute_expires_at=session.absolute_expires_at,
        permissions=[],
    )


@router.get("/session", response_model=SessionResponse)
def session_info(
    session_and_user: tuple[AuthSession, User] = Depends(get_current_session),
) -> SessionResponse:
    session, user = session_and_user
    return SessionResponse(
        user=UserSummary.model_validate(user),
        csrf_token=session.csrf_token,
        idle_expires_at=session.idle_expires_at,
        absolute_expires_at=session.absolute_expires_at,
        permissions=[],
    )


@router.post("/logout")
def logout(
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    session_and_user: tuple[AuthSession, User] = Depends(get_current_session),
    _: None = Depends(require_csrf),
) -> dict[str, str]:
    revoke_session(db, session_and_user[0], reason="logout")
    _clear_cookie(response, settings)
    return {"status": "ok"}
