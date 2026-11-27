import uuid
from typing import Optional
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import (
    get_current_tenant_id,
    require_active_role,
    require_any_permission,
    require_platform_admin,
)
from core.rate_limiter import RateLimiter
from models.tenant import Tenant
from models.user import User
from pydantic import BaseModel, Field

from schemas.tenant import (
    TenantCreate,
    TenantCreateResponse,
    TenantUpdate,
    TenantStatusUpdate,
    TenantAdminPasswordReset,
    TenantListResult,
    TenantStatsResponse
)

from services.tenant_service import TenantService
from services.email_service import send_tenant_credentials

router = APIRouter()


class TenantSlaSettingsPayload(BaseModel):
    reopen_grace_period_days: int = Field(7, ge=0, le=365)


@router.get("/sla-settings", summary="Get workspace SLA & reopen policy settings")
def get_tenant_sla_settings(
    tenant_id: uuid.UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_active_role),
    db: Session = Depends(get_db),
):
    tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")
    settings_dict = tenant.settings or {}
    return {
        "reopen_grace_period_days": int(settings_dict.get("reopen_grace_period_days", 7)),
    }


@router.put("/sla-settings", summary="Update workspace SLA & reopen policy settings")
def update_tenant_sla_settings(
    payload: TenantSlaSettingsPayload,
    tenant_id: uuid.UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "workflow:manage", "master_data:manage")),
    db: Session = Depends(get_db),
):
    tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")
    updated_settings = dict(tenant.settings or {})
    updated_settings["reopen_grace_period_days"] = payload.reopen_grace_period_days
    tenant.settings = updated_settings
    db.commit()
    db.refresh(tenant)
    return {
        "reopen_grace_period_days": int((tenant.settings or {}).get("reopen_grace_period_days", 7)),
    }


@router.get(
    "",
    response_model=TenantListResult,
    summary="List all tenants with pagination and filtering",
    dependencies=[Depends(require_platform_admin)]
)
def list_tenants(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=100),
    search: Optional[str] = Query(default=None),
    plan_id: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin)
):
    return TenantService.list_tenants(
        db=db,
        page=page,
        limit=limit,
        search=search,
        plan_id=plan_id,
        status_filter=status
    )


@router.get(
    "/stats",
    response_model=TenantStatsResponse,
    summary="Get tenant overview statistics",
    dependencies=[Depends(require_platform_admin)]
)
def get_tenant_stats(
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin)
):
    return TenantService.get_tenant_stats(db)


@router.post(
    "",
    response_model=TenantCreateResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[
        Depends(RateLimiter(times=10, seconds=60, scope="tenants:create")),
        Depends(require_platform_admin)
    ]
)
def create_tenant(
    data: TenantCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin)
):
    try:
        tenant, admin = TenantService.create_tenant(db, data)

        recipient_name = f"{admin.first_name} {admin.last_name}".strip()
        pwd = data.admin.password if data.admin else (data.temporary_password or "Admin@123")
        background_tasks.add_task(
            send_tenant_credentials,
            admin.email,
            recipient_name,
            pwd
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


@router.get(
    "/{tenant_id}",
    summary="Get tenant details by ID",
    dependencies=[Depends(require_platform_admin)]
)
def get_tenant_detail(
    tenant_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin)
):
    return TenantService.get_tenant_by_id(db, tenant_id)


@router.patch(
    "/{tenant_id}/status",
    summary="Toggle tenant active/inactive status",
    dependencies=[Depends(require_platform_admin)]
)
def update_tenant_status(
    tenant_id: uuid.UUID,
    data: TenantStatusUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin)
):
    tenant = TenantService.update_tenant_status(db, tenant_id, data.is_active)
    return {"id": tenant.id, "is_active": tenant.is_active}


@router.patch(
    "/{tenant_id}",
    summary="Update tenant details",
    dependencies=[Depends(require_platform_admin)]
)
@router.put(
    "/{tenant_id}",
    summary="Update tenant details",
    dependencies=[Depends(require_platform_admin)]
)
def update_tenant(
    tenant_id: uuid.UUID,
    data: TenantUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin)
):
    return TenantService.update_tenant(db, tenant_id, data)


@router.post(
    "/{tenant_id}/reset-admin-password",
    summary="Reset tenant administrator password",
    dependencies=[Depends(require_platform_admin)]
)
def reset_tenant_admin_password(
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
