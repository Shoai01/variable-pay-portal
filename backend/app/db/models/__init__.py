"""Import every model module here so Alembic autogenerate sees it in Base.metadata."""

from app.db.models.audit_log import AuditLog
from app.db.models.auth import AuthSession, LoginFailure, UserActionToken, UserCredential
from app.db.models.calculation import PayoutCalculation
from app.db.models.company_performance import CompanyPerformance
from app.db.models.employee import Employee
from app.db.models.grade import QuarterlyGrade, QuarterlyGradeHistory
from app.db.models.policy import GradeRule, PolicyVersion
from app.db.models.quarter import Quarter
from app.db.models.salary_history import SalaryHistory
from app.db.models.sso import ExternalIdentity, LinkInvitation, OidcFlow
from app.db.models.user import User

__all__ = [
    "AuditLog",
    "AuthSession",
    "CompanyPerformance",
    "Employee",
    "ExternalIdentity",
    "LinkInvitation",
    "OidcFlow",
    "GradeRule",
    "LoginFailure",
    "PayoutCalculation",
    "PolicyVersion",
    "Quarter",
    "QuarterlyGrade",
    "QuarterlyGradeHistory",
    "SalaryHistory",
    "User",
    "UserActionToken",
    "UserCredential",
]
