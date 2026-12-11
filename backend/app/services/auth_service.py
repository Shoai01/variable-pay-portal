from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import RateLimitedError, UnauthorizedError
from app.core.security import (
    compare_digest,
    generate_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.db.models.auth import AuthSession, LoginFailure, UserCredential
from app.db.models.user import User


def _as_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


def check_rate_limit(db: Session, ip: str | None, username: str, settings: Settings) -> None:
    cutoff = datetime.now(UTC) - timedelta(minutes=settings.login_failure_window_minutes)
    u_hash = hash_token(username.strip().lower())
    user_failures = (
        db.scalar(
            select(func.count(LoginFailure.id)).where(
                LoginFailure.scope == "user",
                LoginFailure.key_hash == u_hash,
                LoginFailure.created_at >= cutoff,
            )
        )
        or 0
    )
    if user_failures >= settings.login_max_failures_per_user:
        raise RateLimitedError("Account temporarily locked due to multiple failed logins.")

    if ip:
        ip_hash = hash_token(ip)
        ip_failures = (
            db.scalar(
                select(func.count(LoginFailure.id)).where(
                    LoginFailure.scope == "ip",
                    LoginFailure.key_hash == ip_hash,
                    LoginFailure.created_at >= cutoff,
                )
            )
            or 0
        )
        if ip_failures >= settings.login_max_failures_per_ip:
            raise RateLimitedError("Too many login attempts from this network.")


def record_login_failure(db: Session, ip: str | None, username: str) -> None:
    now = datetime.now(UTC)
    db.add(
        LoginFailure(scope="user", key_hash=hash_token(username.strip().lower()), created_at=now)
    )
    if ip:
        db.add(LoginFailure(scope="ip", key_hash=hash_token(ip), created_at=now))
    db.commit()


def clear_user_failures(db: Session, username: str) -> None:
    u_hash = hash_token(username.strip().lower())
    db.execute(
        delete(LoginFailure).where(
            LoginFailure.scope == "user",
            LoginFailure.key_hash == u_hash,
        )
    )
    db.commit()


def authenticate_user(
    db: Session, username: str, password: str, ip: str | None, settings: Settings
) -> User:
    check_rate_limit(db, ip, username, settings)
    user = db.scalar(
        select(User).where(User.username == username.strip(), User.is_active.is_(True))
    )
    cred = (
        db.scalar(select(UserCredential).where(UserCredential.user_id == user.id)) if user else None
    )

    if not verify_password(cred.password_hash if cred else None, password) or user is None:
        record_login_failure(db, ip, username)
        raise UnauthorizedError("Invalid username or password.")

    clear_user_failures(db, username)
    return user


def create_session(
    db: Session,
    user: User,
    settings: Settings,
    auth_method: str = "password",  # noqa: S107
    ip: str | None = None,
    ua: str | None = None,
) -> tuple[AuthSession, str]:
    raw_token = generate_token(32)
    now = datetime.now(UTC)
    session = AuthSession(
        user_id=user.id,
        token_hash=hash_token(raw_token),
        csrf_token=generate_token(32),
        created_at=now,
        last_seen_at=now,
        idle_expires_at=now + timedelta(minutes=settings.session_idle_minutes),
        absolute_expires_at=now + timedelta(hours=settings.session_absolute_hours),
        auth_method=auth_method,
        ip_address=ip,
        user_agent=ua[:200] if ua else None,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return session, raw_token


def get_active_session(
    db: Session, raw_token: str, settings: Settings
) -> tuple[AuthSession, User] | None:
    token_h = hash_token(raw_token)
    row = db.execute(
        select(AuthSession, User)
        .join(User, AuthSession.user_id == User.id)
        .where(
            AuthSession.token_hash == token_h,
            AuthSession.revoked_at.is_(None),
            User.is_active.is_(True),
        )
    ).first()
    if not row:
        return None

    session, user = row[0], row[1]
    if session.auth_method in {"google", "microsoft"} and user.role != "Manager":
        revoke_session(db, session, reason="manager_access_removed")
        return None
    now = datetime.now(UTC)

    if now > _as_utc(session.absolute_expires_at):
        revoke_session(db, session, reason="absolute_expiry")
        return None
    if now > _as_utc(session.idle_expires_at):
        revoke_session(db, session, reason="idle_expiry")
        return None

    # Slide idle expiration if active after 60s
    if (now - _as_utc(session.last_seen_at)).total_seconds() > 60:
        session.last_seen_at = now
        session.idle_expires_at = now + timedelta(minutes=settings.session_idle_minutes)
        db.commit()

    return session, user


def revoke_session(db: Session, session: AuthSession, reason: str = "logout") -> None:
    session.revoked_at = datetime.now(UTC)
    session.revoked_reason = reason
    db.commit()


def validate_csrf(session: AuthSession, client_token: str | None) -> bool:
    return bool(client_token and compare_digest(session.csrf_token, client_token))


def seed_initial_admin(db: Session, settings: Settings) -> User | None:
    """Create an initial Admin account on startup if configured and no Admin exists."""
    if not (
        settings.seed_admin_username and settings.seed_admin_password and settings.seed_admin_email
    ):
        return None

    existing_admin = db.scalar(
        select(User).where(User.role == "Admin", User.is_active.is_(True)).limit(1)
    )
    if existing_admin:
        return None

    username = settings.seed_admin_username.strip()
    email = settings.seed_admin_email.strip().lower()

    existing_user = db.scalar(
        select(User).where((User.username == username) | (User.email == email))
    )
    if existing_user:
        return None

    admin = User(
        username=username,
        full_name=settings.seed_admin_name,
        email=email,
        role="Admin",
        is_active=True,
    )
    db.add(admin)
    db.flush()
    db.add(
        UserCredential(
            user_id=admin.id,
            password_hash=hash_password(settings.seed_admin_password.get_secret_value()),
        )
    )
    db.commit()
    db.refresh(admin)
    return admin
