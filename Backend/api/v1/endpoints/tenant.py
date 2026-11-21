from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import require_platform_admin
from core.rate_limiter import RateLimiter

from schemas.tenant import (
    TenantCreate,
    TenantCreateResponse
)

from services.tenant_service import TenantService
from services.email_service import send_tenant_credentials


router = APIRouter()


@router.post(
    "/",
    response_model=TenantCreateResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(RateLimiter(times=10, seconds=60, scope="tenants:create"))]
)
def create_tenant(
    data: TenantCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin)
):

    try:

        tenant, admin = TenantService.create_tenant(
            db,
            data
        )

        recipient_name = f"{admin.first_name} {admin.last_name}".strip()
        background_tasks.add_task(
            send_tenant_credentials,
            admin.email,
            recipient_name,
            data.admin.password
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
