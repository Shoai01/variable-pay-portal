from collections.abc import Callable
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Query, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core.config import Settings, get_settings
from app.core.errors import BadRequestError, ForbiddenError, UnauthorizedError
from app.core.security import hash_password, hash_token
from app.db.models.audit_log import AuditLog
from app.db.models.auth import AuthSession, UserActionToken, UserCredential
from app.db.models.user import User
from app.schemas.auth import (
    LoginRequest,
    ResetPasswordRequest,
    ResetPasswordResponse,
    SessionResponse,
    UserSummary,
)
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
        samesite=settings.cookie_samesite,
        path="/",
        max_age=settings.session_absolute_hours * 3600,
    )


def _clear_cookie(res: Response, settings: Settings) -> None:
    res.delete_cookie(
        key=settings.session_cookie_name,
        path="/",
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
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


@router.get("/verify-reset-token")
def verify_reset_token(
    token: str = Query(..., min_length=10, max_length=128),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    """Verify validity of a one-time activation/reset token before presenting password form."""
    token_h = hash_token(token.strip())
    now = datetime.now(UTC)

    action_token = db.scalar(
        select(UserActionToken).where(
            UserActionToken.token_hash == token_h,
            UserActionToken.used_at.is_(None),
            UserActionToken.expires_at > now,
        )
    )
    if not action_token:
        return {
            "valid": False,
            "message": "This password reset or activation link is invalid or has expired.",
        }

    user = db.scalar(select(User).where(User.id == action_token.user_id, User.is_active.is_(True)))
    if not user:
        return {
            "valid": False,
            "message": "User account associated with this token is inactive or not found.",
        }

    # Mask email e.g. j***e@domain.com
    parts = user.email.split("@")
    if len(parts) == 2 and len(parts[0]) > 2:
        masked_email = f"{parts[0][0]}***{parts[0][-1]}@{parts[1]}"
    else:
        masked_email = user.email

    return {
        "valid": True,
        "full_name": user.full_name,
        "username": user.username,
        "email": masked_email,
        "purpose": action_token.purpose,
    }


@router.post("/reset-password", response_model=ResetPasswordResponse)
def reset_password_with_token(
    req: ResetPasswordRequest,
    db: Session = Depends(get_db),
) -> ResetPasswordResponse:
    """Set or reset password using a cryptographically verified one-time action token."""
    token_h = hash_token(req.token.strip())
    now = datetime.now(UTC)

    action_token = db.scalar(
        select(UserActionToken).where(
            UserActionToken.token_hash == token_h,
            UserActionToken.used_at.is_(None),
            UserActionToken.expires_at > now,
        )
    )
    if not action_token:
        raise BadRequestError("This activation or password reset link is invalid or has expired.")

    user = db.scalar(select(User).where(User.id == action_token.user_id, User.is_active.is_(True)))
    if not user:
        raise BadRequestError("User account associated with this token is not active.")

    with db.begin_nested():
        # Update or create UserCredential
        cred = db.scalar(select(UserCredential).where(UserCredential.user_id == user.id))
        new_hash = hash_password(req.new_password)
        if cred:
            cred.password_hash = new_hash
            cred.password_changed_at = now
        else:
            db.add(
                UserCredential(
                    user_id=user.id,
                    password_hash=new_hash,
                    password_changed_at=now,
                )
            )

        # Mark token used
        action_token.used_at = now

        # Revoke all current active sessions for security
        db.query(AuthSession).filter(
            AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None)
        ).update({"revoked_at": now, "revoked_reason": "password_reset"})

        # Record audit event
        audit = AuditLog(
            user_id=user.id,
            action="PASSWORD_RESET_TOKEN",
            entity_type="users",
            entity_id=user.id,
            details={
                "username": user.username,
                "purpose": action_token.purpose,
            },
        )
        db.add(audit)

    db.commit()

    return ResetPasswordResponse(
        status="ok",
        message="Your password has been successfully updated. You can now log in.",
    )
