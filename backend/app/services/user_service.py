import math
from datetime import UTC, datetime

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.errors import BadRequestError, ConflictError, NotFoundError
from app.core.security import hash_password
from app.db.models.audit_log import AuditLog
from app.db.models.auth import AuthSession, UserCredential
from app.db.models.user import User
from app.schemas.user import (
    UserCreate,
    UserListResponse,
    UserResponse,
    UserSummaryCounters,
    UserUpdate,
)


def list_users(
    db: Session,
    search: str | None = None,
    role: str | None = None,
    is_active: bool | None = None,
    page: int = 1,
    page_size: int = 20,
) -> UserListResponse:
    page = max(1, page)
    page_size = max(1, min(page_size, 100))

    query = select(User)

    if search:
        search_term = f"%{search.strip()}%"
        query = query.where(
            (User.username.ilike(search_term))
            | (User.full_name.ilike(search_term))
            | (User.email.ilike(search_term))
        )

    if role:
        query = query.where(User.role == role)

    if is_active is not None:
        query = query.where(User.is_active.is_(is_active))

    # Count matching records
    count_query = select(func.count(User.id))
    if search:
        search_term = f"%{search.strip()}%"
        count_query = count_query.where(
            (User.username.ilike(search_term))
            | (User.full_name.ilike(search_term))
            | (User.email.ilike(search_term))
        )
    if role:
        count_query = count_query.where(User.role == role)
    if is_active is not None:
        count_query = count_query.where(User.is_active.is_(is_active))

    total = db.scalar(count_query) or 0
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1

    # Paginated results
    offset = (page - 1) * page_size
    users = db.scalars(query.order_by(User.id.asc()).offset(offset).limit(page_size)).all()

    # Overall system counters
    total_users = db.scalar(select(func.count(User.id))) or 0
    admins_count = db.scalar(select(func.count(User.id)).where(User.role == "Admin")) or 0
    payroll_count = db.scalar(select(func.count(User.id)).where(User.role == "Payroll")) or 0
    managers_count = db.scalar(select(func.count(User.id)).where(User.role == "Manager")) or 0
    active_count = db.scalar(select(func.count(User.id)).where(User.is_active.is_(True))) or 0
    inactive_count = total_users - active_count

    return UserListResponse(
        items=[UserResponse.model_validate(u) for u in users],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        summary=UserSummaryCounters(
            total=total_users,
            admins=admins_count,
            payroll=payroll_count,
            managers=managers_count,
            active=active_count,
            inactive=inactive_count,
        ),
    )


def get_user_by_id(db: Session, user_id: int) -> User:
    user = db.scalar(select(User).where(User.id == user_id))
    if not user:
        raise NotFoundError("User not found.")
    return user


def create_user(db: Session, req: UserCreate, actor_id: int | None) -> User:
    # Uniqueness checks
    existing_username = db.scalar(select(User).where(User.username.ilike(req.username.strip())))
    if existing_username:
        raise ConflictError(f"Username '{req.username}' is already taken.")

    existing_email = db.scalar(select(User).where(User.email.ilike(req.email.strip())))
    if existing_email:
        raise ConflictError(f"Email '{req.email}' is already registered.")

    with db.begin_nested():
        new_user = User(
            username=req.username.strip(),
            full_name=req.full_name.strip(),
            email=req.email.strip().lower(),
            role=req.role,
            is_active=True,
        )
        db.add(new_user)
        db.flush()

        credential = UserCredential(
            user_id=new_user.id,
            password_hash=hash_password(req.password),
        )
        db.add(credential)

        audit = AuditLog(
            user_id=actor_id,
            action="CREATE_USER",
            entity_type="users",
            entity_id=new_user.id,
            details={
                "username": new_user.username,
                "role": new_user.role,
                "email": new_user.email,
            },
        )
        db.add(audit)

    db.commit()
    db.refresh(new_user)
    return new_user


def update_user(
    db: Session,
    user_id: int,
    req: UserUpdate,
    actor_id: int | None,
) -> User:
    user = get_user_by_id(db, user_id)

    if actor_id == user_id and req.is_active is False:
        raise BadRequestError("You cannot deactivate your own administrative account.")

    revoke_sessions = False

    with db.begin_nested():
        if req.full_name is not None:
            user.full_name = req.full_name.strip()

        if req.email is not None and req.email.strip().lower() != user.email:
            new_email = req.email.strip().lower()
            existing_email = db.scalar(
                select(User).where(User.email.ilike(new_email), User.id != user_id)
            )
            if existing_email:
                raise ConflictError(f"Email '{new_email}' is already in use by another user.")
            user.email = new_email

        if req.role is not None and req.role != user.role:
            user.role = req.role
            revoke_sessions = True

        if req.is_active is not None and req.is_active != user.is_active:
            user.is_active = req.is_active
            if not req.is_active:
                revoke_sessions = True

        if revoke_sessions:
            now = datetime.now(UTC)
            db.execute(
                update(AuthSession)
                .where(AuthSession.user_id == user_id, AuthSession.revoked_at.is_(None))
                .values(revoked_at=now, revoked_reason="role_or_status_change")
            )

        audit = AuditLog(
            user_id=actor_id,
            action="UPDATE_USER",
            entity_type="users",
            entity_id=user.id,
            details={
                "role": user.role,
                "is_active": user.is_active,
                "sessions_revoked": revoke_sessions,
            },
        )
        db.add(audit)

    db.commit()
    db.refresh(user)
    return user


def reset_user_password(
    db: Session,
    user_id: int,
    new_password: str,
    actor_id: int | None,
) -> None:
    user = get_user_by_id(db, user_id)

    with db.begin_nested():
        now = datetime.now(UTC)
        cred = db.scalar(select(UserCredential).where(UserCredential.user_id == user_id))
        if cred:
            cred.password_hash = hash_password(new_password)
            cred.password_changed_at = now
            cred.failed_attempts = 0
            cred.locked_until = None
        else:
            new_cred = UserCredential(
                user_id=user_id,
                password_hash=hash_password(new_password),
                password_changed_at=now,
            )
            db.add(new_cred)

        # Immediately revoke all existing sessions
        db.execute(
            update(AuthSession)
            .where(AuthSession.user_id == user_id, AuthSession.revoked_at.is_(None))
            .values(revoked_at=now, revoked_reason="password_reset")
        )

        audit = AuditLog(
            user_id=actor_id,
            action="RESET_PASSWORD",
            entity_type="users",
            entity_id=user.id,
            details={"user_id": user.id, "username": user.username},
        )
        db.add(audit)

    db.commit()
