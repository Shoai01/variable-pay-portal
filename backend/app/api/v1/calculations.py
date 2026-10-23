"""Variable Pay Calculations API Router.

Stage 5 Implementation: Runs deterministic payout calculations using approved
policy rules, weightings, and proration formulas.
"""

from fastapi import APIRouter

router = APIRouter(prefix="/calculations", tags=["calculations"])
