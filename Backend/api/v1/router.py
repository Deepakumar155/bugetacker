from fastapi import APIRouter

from api.v1.endpoints import tenant
from api.v1.endpoints import auth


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