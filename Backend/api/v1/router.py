from fastapi import APIRouter

from api.v1.endpoints import superadmin_auth, tenant

api_router = APIRouter()

api_router.include_router(
    superadmin_auth.router,
    prefix="/superadmin/auth",
    tags=["Super Admin Authentication"],
)
api_router.include_router(
    tenant.router,
    prefix="/platform-admin/tenants",
    tags=["Platform Admin - Tenant Management"],
)
