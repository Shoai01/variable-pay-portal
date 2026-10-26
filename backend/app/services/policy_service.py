from datetime import date
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import BadRequestError, ConflictError, NotFoundError
from app.db.models.audit_log import AuditLog
from app.db.models.policy import GradeRule, PolicyVersion
from app.db.models.user import User
from app.schemas.policy import (
    CreatePolicyRequest,
    GradeRuleItem,
    PolicyListResponse,
    PolicyVersionResponse,
    UpdatePolicyRequest,
)

DEFAULT_GRADE_FACTORS = [
    ("Grade A", Decimal("100.00")),
    ("Grade B", Decimal("80.00")),
    ("Grade C", Decimal("60.00")),
    ("Grade D", Decimal("40.00")),
    ("Not Payable", Decimal("0.00")),
]


def _to_response(pv: PolicyVersion) -> PolicyVersionResponse:
    grade_items = [
        GradeRuleItem(
            id=gr.id,
            grade=gr.grade,
            payout_percentage=gr.payout_percentage,
            is_active=gr.is_active,
        )
        for gr in sorted(pv.grade_rules, key=lambda r: r.grade)
    ]
    creator_name = pv.creator.full_name if pv.creator else f"User {pv.created_by}"
    return PolicyVersionResponse(
        id=pv.id,
        version=pv.version,
        name=pv.name,
        description=pv.description,
        effective_from=pv.effective_from,
        effective_to=pv.effective_to,
        status=pv.status,
        individual_weight_percentage=pv.individual_weight_percentage,
        company_weight_percentage=pv.company_weight_percentage,
        target_variable_percentage=pv.target_variable_percentage,
        proration_method=pv.proration_method,
        resigned_employee_eligible=pv.resigned_employee_eligible,
        created_by=pv.created_by,
        creator_name=creator_name,
        created_at=pv.created_at,
        updated_at=pv.updated_at,
        grade_rules=grade_items,
    )


def ensure_default_policy(db: Session, creator_id: int | None = None) -> PolicyVersion:
    """Seeds the initial FY27 default policy if no policies exist in the database."""
    existing = db.scalar(select(PolicyVersion).limit(1))
    if existing:
        return existing

    if creator_id is None:
        first_user = db.scalar(
            select(User).where(User.role.in_(("Payroll", "Admin"))).order_by(User.id.asc()).limit(1)
        )
        if not first_user:
            first_user = db.scalar(select(User).order_by(User.id.asc()).limit(1))
        creator_id = first_user.id if first_user else 1

    default_policy = PolicyVersion(
        version="FY27-V1.0",
        name="FY27 Corporate Variable Pay Policy",
        description="Standard corporate variable pay policy with 80% individual grade and 20% company performance weighting.",
        effective_from=date(2026, 4, 1),
        effective_to=None,
        status="Active",
        individual_weight_percentage=Decimal("80.00"),
        company_weight_percentage=Decimal("20.00"),
        target_variable_percentage=Decimal("10.00"),
        proration_method="calendar_days",
        resigned_employee_eligible=False,
        created_by=creator_id,
    )
    db.add(default_policy)
    db.flush()

    for grade_name, factor in DEFAULT_GRADE_FACTORS:
        rule = GradeRule(
            policy_version_id=default_policy.id,
            grade=grade_name,
            payout_percentage=factor,
            is_active=True,
        )
        db.add(rule)

    db.add(
        AuditLog(
            user_id=creator_id,
            action="policy_seeded",
            entity_type="policy_versions",
            entity_id=default_policy.id,
            details={
                "version": default_policy.version,
                "weights": "80/20",
                "status": "Active",
            },
        )
    )
    db.commit()
    db.refresh(default_policy)
    return default_policy


def get_active_policy(db: Session) -> PolicyVersionResponse:
    """Returns the currently active variable pay policy. Seeds default if empty."""
    ensure_default_policy(db)
    active = db.scalar(
        select(PolicyVersion)
        .where(PolicyVersion.status == "Active")
        .order_by(PolicyVersion.id.desc())
        .limit(1)
    )
    if not active:
        # Fallback to the latest policy
        active = db.scalar(select(PolicyVersion).order_by(PolicyVersion.id.desc()).limit(1))
    if not active:
        raise NotFoundError("No active policy found.")
    return _to_response(active)


def list_policies(db: Session) -> PolicyListResponse:
    """Lists all policy versions (Draft, Active, Inactive)."""
    ensure_default_policy(db)
    policies = db.scalars(select(PolicyVersion).order_by(PolicyVersion.id.desc())).all()
    items = [_to_response(p) for p in policies]
    active_item = next((i for i in items if i.status == "Active"), None)
    return PolicyListResponse(
        items=items,
        total=len(items),
        active_policy=active_item,
    )


def get_policy(db: Session, policy_id: int) -> PolicyVersionResponse:
    policy = db.get(PolicyVersion, policy_id)
    if not policy:
        raise NotFoundError(f"Policy version with ID {policy_id} not found.")
    return _to_response(policy)


def create_policy(
    db: Session,
    user: User,
    req: CreatePolicyRequest,
) -> PolicyVersionResponse:
    # Check duplicate version code
    existing = db.scalar(select(PolicyVersion).where(PolicyVersion.version == req.version.strip()))
    if existing:
        raise ConflictError(f"Policy version '{req.version.strip()}' already exists.")

    new_policy = PolicyVersion(
        version=req.version.strip(),
        name=req.name.strip(),
        description=req.description.strip() if req.description else None,
        effective_from=req.effective_from,
        effective_to=req.effective_to,
        status="Draft",
        individual_weight_percentage=req.individual_weight_percentage,
        company_weight_percentage=req.company_weight_percentage,
        target_variable_percentage=req.target_variable_percentage,
        proration_method=req.proration_method,
        resigned_employee_eligible=req.resigned_employee_eligible,
        created_by=user.id,
    )
    db.add(new_policy)
    db.flush()

    # Populate grade rules
    if req.grade_rules:
        for gr in req.grade_rules:
            rule = GradeRule(
                policy_version_id=new_policy.id,
                grade=gr.grade.strip(),
                payout_percentage=gr.payout_percentage,
                is_active=gr.is_active,
            )
            db.add(rule)
    else:
        for grade_name, factor in DEFAULT_GRADE_FACTORS:
            rule = GradeRule(
                policy_version_id=new_policy.id,
                grade=grade_name,
                payout_percentage=factor,
                is_active=True,
            )
            db.add(rule)

    db.add(
        AuditLog(
            user_id=user.id,
            action="policy_created",
            entity_type="policy_versions",
            entity_id=new_policy.id,
            details={
                "version": new_policy.version,
                "name": new_policy.name,
                "individual_weight": float(new_policy.individual_weight_percentage),
                "company_weight": float(new_policy.company_weight_percentage),
            },
        )
    )
    db.commit()
    db.refresh(new_policy)
    return _to_response(new_policy)


def update_policy(
    db: Session,
    user: User,
    policy_id: int,
    req: UpdatePolicyRequest,
) -> PolicyVersionResponse:
    policy = db.get(PolicyVersion, policy_id)
    if not policy:
        raise NotFoundError(f"Policy version with ID {policy_id} not found.")

    if policy.status != "Draft":
        raise BadRequestError(
            f"Policy version '{policy.version}' is {policy.status} and cannot be modified. "
            "Active and Inactive policies are immutable to preserve audit integrity. "
            "Please create a new Draft version instead."
        )

    # Validate weight sums if partial update
    ind_weight = (
        req.individual_weight_percentage
        if req.individual_weight_percentage is not None
        else policy.individual_weight_percentage
    )
    comp_weight = (
        req.company_weight_percentage
        if req.company_weight_percentage is not None
        else policy.company_weight_percentage
    )
    if ind_weight + comp_weight != Decimal("100.00") and ind_weight + comp_weight != Decimal("100"):
        raise BadRequestError(
            f"Component weights must sum to exactly 100% (Individual: {ind_weight}%, Company: {comp_weight}%)."
        )

    if req.name is not None:
        policy.name = req.name.strip()
    if req.description is not None:
        policy.description = req.description.strip() if req.description else None
    if req.effective_from is not None:
        policy.effective_from = req.effective_from
    if req.effective_to is not None:
        policy.effective_to = req.effective_to
    if req.individual_weight_percentage is not None:
        policy.individual_weight_percentage = req.individual_weight_percentage
    if req.company_weight_percentage is not None:
        policy.company_weight_percentage = req.company_weight_percentage
    if req.target_variable_percentage is not None:
        policy.target_variable_percentage = req.target_variable_percentage
    if req.proration_method is not None:
        policy.proration_method = req.proration_method
    if req.resigned_employee_eligible is not None:
        policy.resigned_employee_eligible = req.resigned_employee_eligible

    # Update grade rules if supplied
    if req.grade_rules is not None:
        # Delete existing and replace with new set
        for old_rule in list(policy.grade_rules):
            db.delete(old_rule)
        db.flush()

        for gr in req.grade_rules:
            rule = GradeRule(
                policy_version_id=policy.id,
                grade=gr.grade.strip(),
                payout_percentage=gr.payout_percentage,
                is_active=gr.is_active,
            )
            db.add(rule)

    db.add(
        AuditLog(
            user_id=user.id,
            action="policy_updated",
            entity_type="policy_versions",
            entity_id=policy.id,
            details={
                "version": policy.version,
                "name": policy.name,
                "individual_weight": float(policy.individual_weight_percentage),
                "company_weight": float(policy.company_weight_percentage),
            },
        )
    )
    db.commit()
    db.refresh(policy)
    return _to_response(policy)


def activate_policy(db: Session, user: User, policy_id: int) -> PolicyVersionResponse:
    """Activates a policy version and archives previously active policies to Inactive."""
    policy = db.get(PolicyVersion, policy_id)
    if not policy:
        raise NotFoundError(f"Policy version with ID {policy_id} not found.")

    if policy.status == "Active":
        return _to_response(policy)

    # Archive all currently Active policies
    active_policies = db.scalars(select(PolicyVersion).where(PolicyVersion.status == "Active")).all()
    for ap in active_policies:
        ap.status = "Inactive"

    policy.status = "Active"

    db.add(
        AuditLog(
            user_id=user.id,
            action="policy_activated",
            entity_type="policy_versions",
            entity_id=policy.id,
            details={
                "version": policy.version,
                "archived_count": len(active_policies),
            },
        )
    )
    db.commit()
    db.refresh(policy)
    return _to_response(policy)
