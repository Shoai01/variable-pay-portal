"""Audit Log API Router.

Provides authorized export and querying of system audit trails.
"""

from fastapi import APIRouter

router = APIRouter(prefix="/audit", tags=["audit"])
