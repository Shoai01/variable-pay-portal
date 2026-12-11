from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import ForbiddenError
from app.core.security import generate_token, hash_token
from app.db.models import AuditLog, ExternalIdentity, LinkInvitation, OidcFlow, User
from app.services import oidc

DENIED = "Manager sign-in could not be completed. Contact your portal administrator."


def manager(db: Session, user_id: int) -> User:
    user = db.scalar(
        select(User)
        .where(User.id == user_id, User.role == "Manager", User.is_active.is_(True))
        .with_for_update()
    )
    if user is None:
        raise ForbiddenError(DENIED)
    return user


def invite(
    db: Session,
    provider: oidc.Provider,
    user_id: int,
    approved_by: int,
    work_identity: str,
    settings: Settings,
) -> str:
    manager(db, user_id)
    token = generate_token()
    now = datetime.now(UTC)
    db.add(
        LinkInvitation(
            token_hash=hash_token(token),
            user_id=user_id,
            approved_by=approved_by,
            issuer=provider.issuer,
            work_identity=work_identity,
            expires_at=now + timedelta(hours=settings.activation_token_hours),
        )
    )
    db.add(
        AuditLog(
            user_id=approved_by,
            action="SSO_INVITATION_CREATED",
            entity_type="users",
            entity_id=user_id,
            details={"provider": provider.name},
        )
    )
    db.commit()
    return token


def start(db: Session, provider: oidc.Provider, invitation: str | None) -> tuple[str, str]:
    now = datetime.now(UTC)
    state, browser = generate_token(), generate_token()
    flow = OidcFlow(
        state_hash=hash_token(state),
        browser_hash=hash_token(browser),
        issuer=provider.issuer,
        nonce=generate_token(),
        verifier=generate_token(48),
        invitation_hash=hash_token(invitation) if invitation else None,
        expires_at=now + timedelta(minutes=10),
    )
    url = oidc.authorization_url(provider, state, flow)
    db.execute(delete(OidcFlow).where(OidcFlow.expires_at <= now))
    db.add(flow)
    db.commit()
    return url, browser


def finish(db: Session, provider: oidc.Provider, browser: str, state: str, code: str) -> User:
    flow = db.scalar(
        delete(OidcFlow)
        .where(
            OidcFlow.state_hash == hash_token(state),
            OidcFlow.browser_hash == hash_token(browser),
            OidcFlow.issuer == provider.issuer,
            OidcFlow.expires_at > datetime.now(UTC),
        )
        .returning(OidcFlow)
    )
    if flow is None:
        raise ForbiddenError(DENIED)
    db.expunge(flow)
    db.commit()  # Claim the browser transaction once, before contacting the token endpoint.
    try:
        subject, work_identity = oidc.verified_identity(provider, flow, code)
    except Exception:
        # Provider errors may contain credentials or personally identifying claims.
        raise ForbiddenError(DENIED) from None
    identity = db.scalar(
        select(ExternalIdentity).where(
            ExternalIdentity.issuer == provider.issuer, ExternalIdentity.subject == subject
        )
    )
    if flow.invitation_hash is None:
        if identity is None:
            raise ForbiddenError(DENIED)
        return manager(db, identity.user_id)

    now = datetime.now(UTC)
    user_id = db.scalar(
        update(LinkInvitation)
        .where(
            LinkInvitation.token_hash == flow.invitation_hash,
            LinkInvitation.used_at.is_(None),
            LinkInvitation.expires_at > now,
            LinkInvitation.issuer == provider.issuer,
            LinkInvitation.work_identity == work_identity,
        )
        .values(used_at=now)
        .returning(LinkInvitation.user_id)
    )
    if user_id is None or identity is not None:
        db.rollback()
        raise ForbiddenError(DENIED)
    user = manager(db, user_id)
    db.add(
        ExternalIdentity(
            user_id=user.id, provider=provider.name, issuer=provider.issuer, subject=subject
        )
    )
    db.add(
        AuditLog(
            user_id=user.id,
            action="SSO_IDENTITY_LINKED",
            entity_type="users",
            entity_id=user.id,
            details={"provider": provider.name},
        )
    )
    try:
        db.flush()  # The caller commits the identity, invitation and portal session together.
    except IntegrityError:
        db.rollback()
        raise ForbiddenError(DENIED) from None
    return user
