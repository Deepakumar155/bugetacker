import uuid
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import require_platform_admin

from schemas.tenant import (
    TenantUpdate,
    TenantAdminPasswordReset
)

from services.tenant_service import TenantService

router = APIRouter()


@router.get(
    "/tenants/{tenant_id}",
    summary="Get tenant details by ID",
    dependencies=[Depends(require_platform_admin)]
)
def get_superadmin_tenant_detail(
    tenant_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin)
):
    return TenantService.get_tenant_by_id(db, tenant_id)


@router.patch(
    "/tenants/{tenant_id}",
    summary="Update tenant details",
    dependencies=[Depends(require_platform_admin)]
)
@router.put(
    "/tenants/{tenant_id}",
    summary="Update tenant details",
    dependencies=[Depends(require_platform_admin)]
)
def update_superadmin_tenant(
    tenant_id: uuid.UUID,
    data: TenantUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin)
):
    return TenantService.update_tenant(db, tenant_id, data)


@router.post(
    "/tenants/{tenant_id}/reset-admin-password",
    summary="Reset tenant administrator password",
    dependencies=[Depends(require_platform_admin)]
)
def reset_superadmin_tenant_admin_password(
    tenant_id: uuid.UUID,
    data: TenantAdminPasswordReset,
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin)
):
    return TenantService.reset_tenant_admin_password(
        db,
        tenant_id,
        data.temporary_password,
        data.require_password_reset
    )
