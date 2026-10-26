from fastapi import APIRouter

from app.api.v1 import (
    auth,
    calculations,
    company_performance,
    dashboard,
    employees,
    grading,
    health,
    imports,
    notifications,
    policies,
    reports,
    salary_history,
    users,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(dashboard.router)
api_router.include_router(employees.router)
api_router.include_router(imports.router)
api_router.include_router(users.router)
api_router.include_router(grading.router)
api_router.include_router(salary_history.router)
api_router.include_router(company_performance.router)
api_router.include_router(notifications.router)
api_router.include_router(policies.router)
api_router.include_router(calculations.router)
api_router.include_router(reports.router)
