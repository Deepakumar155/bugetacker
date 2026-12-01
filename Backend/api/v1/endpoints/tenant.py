import uuid
from typing import List, Optional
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
from services.sla_service import SlaService
from services.email_service import send_tenant_credentials
from services.audit_service import AuditService, compute_diff

router = APIRouter()


class BugPrioritySlaRulePayload(BaseModel):
    priority_id: str
    resolution_hours: float = Field(..., gt=0, le=720)
    warning_threshold_pct: int = Field(80, ge=50, le=99)
    escalation_enabled: bool = False
    escalate_to_type: str = Field("NONE")
    escalate_to_user_id: Optional[str] = None
    escalate_to_role_id: Optional[str] = None


class TenantSlaSettingsPayload(BaseModel):
    reopen_grace_period_days: int = Field(7, ge=0, le=365)
    bug_priority_slas: Optional[List[BugPrioritySlaRulePayload]] = None


@router.get("/sla-settings", summary="Get workspace SLA & reopen policy settings")
def get_tenant_sla_settings(
    tenant_id: uuid.UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_active_role),
    db: Session = Depends(get_db),
):
    return SlaService.get_sla_settings(db, tenant_id)


@router.put("/sla-settings", summary="Update workspace SLA & reopen policy settings")
def update_tenant_sla_settings(
    payload: TenantSlaSettingsPayload,
    tenant_id: uuid.UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "workflow:manage", "master_data:manage")),
    db: Session = Depends(get_db),
):
    rules_payload = (
        [item.model_dump() for item in payload.bug_priority_slas]
        if payload.bug_priority_slas is not None
        else None
    )
    result = SlaService.update_sla_settings(
        db=db,
        tenant_id=tenant_id,
        reopen_grace_period_days=payload.reopen_grace_period_days,
        bug_priority_slas=rules_payload,
    )
    AuditService.log(
        db,
        action="sla_settings.updated",
        scope="tenant",
        category="configuration",
        user=current_user,
        tenant_id=tenant_id,
        severity="info",
        entity_type="tenant_sla_settings",
        entity_id=tenant_id,
        summary=f"Updated workspace SLA & reopen policy (grace period: {payload.reopen_grace_period_days} days)",
        new_values={
            "reopen_grace_period_days": payload.reopen_grace_period_days,
            "bug_priority_slas_count": len(rules_payload) if rules_payload is not None else 0,
        },
        status_code=200,
        commit=True,
    )
    return result


@router.post("/sla-escalations/check", summary="Check open bugs for SLA breaches and escalate to configured person or role")
def check_tenant_sla_escalations(
    tenant_id: uuid.UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "workflow:manage", "master_data:manage")),
    db: Session = Depends(get_db),
):
    return SlaService.check_and_escalate_breached_bugs(db, tenant_id)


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

        AuditService.log(
            db,
            action="tenant.created",
            scope="platform",
            category="tenant_lifecycle",
            user=current_user,
            tenant_id=tenant.id,
            severity="info",
            entity_type="tenant",
            entity_id=tenant.id,
            entity_name=tenant.tenant_name,
            summary=f"Created tenant '{tenant.tenant_name}' ({tenant.slug}) with admin {admin.email}",
            new_values={
                "tenant_name": tenant.tenant_name,
                "slug": tenant.slug,
                "plan_id": str(tenant.plan_id) if tenant.plan_id else None,
                "max_employees": tenant.max_employees,
                "max_admins": tenant.max_admins,
                "admin_email": admin.email,
            },
            status_code=201,
            commit=True,
        )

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
    AuditService.log(
        db,
        action="tenant.activated" if tenant.is_active else "tenant.suspended",
        scope="platform",
        category="tenant_lifecycle",
        user=current_user,
        tenant_id=tenant.id,
        severity="info" if tenant.is_active else "warning",
        entity_type="tenant",
        entity_id=tenant.id,
        entity_name=tenant.tenant_name,
        summary=f"{'Activated' if tenant.is_active else 'Suspended'} tenant '{tenant.tenant_name}'",
        old_values={"is_active": not tenant.is_active},
        new_values={"is_active": tenant.is_active},
        status_code=200,
        commit=True,
    )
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
