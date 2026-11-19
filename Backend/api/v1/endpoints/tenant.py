from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import require_platform_admin

from schemas.tenant import (
    TenantCreate,
    TenantCreateResponse
)

from services.tenant_service import TenantService


router = APIRouter()


@router.post(
    "/",
    response_model=TenantCreateResponse,
    status_code=status.HTTP_201_CREATED
)
def create_tenant(
    data: TenantCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin)
):

    try:

        tenant, admin = TenantService.create_tenant(
            db,
            data
        )

        return {
            "message": "Tenant and tenant administrator created successfully",
            "tenant": tenant,
            "admin": admin
        }

    except ValueError as exc:

        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc)
        )