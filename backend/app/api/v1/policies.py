"""Policy Management API Router.

Stage 5 Implementation: Manages variable pay policy versions and grade rules
once approved by executive leadership.
"""

from fastapi import APIRouter

router = APIRouter(prefix="/policies", tags=["policies"])
