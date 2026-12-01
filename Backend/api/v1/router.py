from fastapi import APIRouter

from api.v1.endpoints import tenant
from api.v1.endpoints import auth
from api.v1.endpoints import master_data
from api.v1.endpoints import workflows
from api.v1.endpoints import issues
from api.v1.endpoints import test_management
from api.v1.endpoints import test_execution
from api.v1.endpoints import attachments
from api.v1.endpoints import notification_rules
from api.v1.endpoints import projects
from api.v1.endpoints import users
from api.v1.endpoints import roles
from api.v1.endpoints import teams
from api.v1.endpoints import approval_configs
from api.v1.endpoints import time_logs
from api.v1.endpoints import timesheets
from api.v1.endpoints import plans
from api.v1.endpoints import superadmin
from api.v1.endpoints import demo_users
from api.v1.endpoints import analytics
from api.v1.endpoints import dashboard
from api.v1.endpoints import reports
from api.v1.endpoints import audit_logs
from api.v1.endpoints import subscriptions


api_router = APIRouter()

api_router.include_router(
    auth.router,
    prefix="/auth",
    tags=["Authentication"]
)

api_router.include_router(
    tenant.router,
    prefix="/tenants",
    tags=["Tenants"]
)

api_router.include_router(
    projects.router,
    prefix="/projects",
    tags=["Projects"]
)

# Users and tenant-usage share the same module; no prefix so paths are /users/... and /tenant/usage
api_router.include_router(
    users.router,
    tags=["Users"]
)

api_router.include_router(
    master_data.router,
    prefix="/master-data",
    tags=["Master Data Engine"]
)

api_router.include_router(
    workflows.router,
    prefix="/workflows",
    tags=["Workflows & Approvals"]
)

api_router.include_router(
    issues.router,
    prefix="/issues",
    tags=["Issues & Bugs"]
)

api_router.include_router(
    test_management.router,
    tags=["Test Specification Management"]
)

api_router.include_router(
    test_execution.router,
    tags=["Test Execution & Run Management"]
)

api_router.include_router(
    attachments.router,
    tags=["Attachments"]
)

api_router.include_router(
    notification_rules.router,
    tags=["Notification Rules"]
)

api_router.include_router(
    roles.router,
    prefix="/roles",
    tags=["Roles & Permissions"]
)

api_router.include_router(
    teams.router,
    prefix="/teams",
    tags=["Teams"]
)

api_router.include_router(
    approval_configs.router,
    prefix="/approval-configs",
    tags=["Approval Configuration"]
)

api_router.include_router(
    time_logs.router,
    prefix="/time-logs",
    tags=["Time Tracking & Timesheet"]
)

api_router.include_router(
    timesheets.router,
    prefix="/timesheets",
    tags=["Periodic Timesheets & Approvals"]
)

api_router.include_router(
    plans.router,
    prefix="/plans",
    tags=["Subscription Plans"]
)
api_router.include_router(
    subscriptions.router,
    prefix="/subscriptions",
    tags=["Tenant Subscriptions"]
)

api_router.include_router(
    superadmin.router,
    prefix="/superadmin",
    tags=["Superadmin Operations"]
)

api_router.include_router(
    demo_users.router,
    prefix="/superadmin/demo-users",
    tags=["Demo Users"]
)

api_router.include_router(
    analytics.router,
    prefix="/analytics",
    tags=["Analytics & Metrics"]
)

api_router.include_router(
    dashboard.router,
    prefix="/dashboard",
    tags=["Workspace Dashboard"]
)

api_router.include_router(
    reports.router,
    prefix="/reports",
    tags=["Configurable Reports"]
)

api_router.include_router(
    audit_logs.router,
    tags=["Audit Logs"]
)


