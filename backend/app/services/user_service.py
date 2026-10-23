from datetime import UTC, datetime

from sqlalchemy import case, func, or_, select, update
from sqlalchemy.orm import Session

from app.core.errors import BadRequestError, ConflictError, NotFoundError
from app.core.pagination import escape_like, resolve_page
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
    page_size: int = 10,
) -> UserListResponse:
    conditions = []
    if search and search.strip():
        term = f"%{escape_like(search.strip())}%"
        conditions.append(
            or_(
                User.username.ilike(term, escape="\\"),
                User.full_name.ilike(term, escape="\\"),
                User.email.ilike(term, escape="\\"),
            )
        )
    if role:
        conditions.append(User.role == role)
    if is_active is not None:
        conditions.append(User.is_active.is_(is_active))

    total = db.scalar(select(func.count(User.id)).where(*conditions)) or 0
    window = resolve_page(total, page, page_size)

    users = db.scalars(
        select(User)
        .where(*conditions)
        .order_by(User.id.asc())
        .offset(window.offset)
        .limit(window.page_size)
    ).all()

    # Overall (unfiltered) system counters in a single query.
    total_users, admins_count, payroll_count, managers_count, active_count = db.execute(
        select(
            func.count(User.id),
            *(
                func.coalesce(func.sum(case((User.role == r, 1), else_=0)), 0)
                for r in ("Admin", "Payroll", "Manager")
            ),
            func.coalesce(func.sum(case((User.is_active.is_(True), 1), else_=0)), 0),
        )
    ).one()
    inactive_count = total_users - active_count

    return UserListResponse(
        items=[UserResponse.model_validate(u) for u in users],
        total=total,
        page=window.page,
        page_size=window.page_size,
        total_pages=window.total_pages,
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

        if new_user.role == "Manager":
            from app.services.manager_import_service import link_unassigned_employees_for_manager

            link_unassigned_employees_for_manager(db, new_user)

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
