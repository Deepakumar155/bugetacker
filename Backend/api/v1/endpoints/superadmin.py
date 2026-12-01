import uuid
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import require_platform_admin

from models.tenant import Tenant
from schemas.tenant import (
    TenantUpdate,
    TenantAdminPasswordReset
)

from services.tenant_service import TenantService
from services.audit_service import AuditService, compute_diff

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
    existing = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    old_snap = {
        "tenant_name": existing.tenant_name,
        "domain": existing.domain,
        "industry": existing.industry,
        "plan_id": str(existing.plan_id) if existing.plan_id else None,
        "max_employees": existing.max_employees,
        "max_admins": existing.max_admins,
        "is_active": existing.is_active,
    } if existing else {}
    updated = TenantService.update_tenant(db, tenant_id, data)
    refreshed = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    new_snap = {
        "tenant_name": refreshed.tenant_name,
        "domain": refreshed.domain,
        "industry": refreshed.industry,
        "plan_id": str(refreshed.plan_id) if refreshed.plan_id else None,
        "max_employees": refreshed.max_employees,
        "max_admins": refreshed.max_admins,
        "is_active": refreshed.is_active,
    } if refreshed else {}
    old_diff, new_diff = compute_diff(old_snap, new_snap)
    AuditService.log(
        db,
        action="tenant.updated",
        scope="platform",
        category="tenant_lifecycle",
        user=current_user,
        tenant_id=tenant_id,
        severity="info",
        entity_type="tenant",
        entity_id=tenant_id,
        entity_name=refreshed.tenant_name if refreshed else None,
        summary=f"Updated tenant '{refreshed.tenant_name if refreshed else tenant_id}'",
        old_values=old_diff,
        new_values=new_diff,
        status_code=200,
        commit=True,
    )
    return updated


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
    result = TenantService.reset_tenant_admin_password(
        db,
        tenant_id,
        data.temporary_password,
        data.require_password_reset
    )
    tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    AuditService.log(
        db,
        action="tenant.admin_password_reset",
        scope="platform",
        category="security",
        user=current_user,
        tenant_id=tenant_id,
        severity="critical",
        entity_type="tenant",
        entity_id=tenant_id,
        entity_name=tenant.tenant_name if tenant else None,
        summary=f"Platform admin reset tenant administrator password for '{tenant.tenant_name if tenant else tenant_id}'",
        new_values={"require_password_reset": data.require_password_reset},
        status_code=200,
        commit=True,
    )
    return result
