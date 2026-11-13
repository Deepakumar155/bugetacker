from fastapi import APIRouter

from api.v1.endpoints import superadmin_auth


api_router = APIRouter()

api_router.include_router(
    superadmin_auth.router,
    prefix="/superadmin/auth",
    tags=["Super Admin Authentication"]
)