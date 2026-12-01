import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import require_platform_admin
from schemas.demo_user import (
    DemoUserCreate,
    DemoUserExtend,
    DemoUserItem,
    DemoUserListResult,
    DemoUserPasswordReset,
    DemoUserStatsResponse,
    DemoUserStatusUpdate,
    DemoUserUpdate,
    TenantRoleOption,
)
from services.audit_service import AuditService, compute_diff
from services.demo_user_service import DemoUserService

router = APIRouter()


@router.get(
    "",
    response_model=DemoUserListResult,
    summary="List demo users across tenants",
    dependencies=[Depends(require_platform_admin)],
)
def list_demo_users(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=100),
    search: Optional[str] = Query(default=None),
    tenant_id: Optional[uuid.UUID] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
):
    return DemoUserService.list_demo_users(
        db=db,
        page=page,
        limit=limit,
        search=search,
        tenant_id=tenant_id,
        status_filter=status_filter,
    )


@router.get(
    "/stats",
    response_model=DemoUserStatsResponse,
    summary="Get demo user statistics",
    dependencies=[Depends(require_platform_admin)],
)
def get_demo_user_stats(db: Session = Depends(get_db)):
    return DemoUserService.get_stats(db)


@router.get(
    "/tenants/{tenant_id}/roles",
    response_model=List[TenantRoleOption],
    summary="List active roles for a tenant to assign to a demo user",
    dependencies=[Depends(require_platform_admin)],
)
def list_tenant_roles_for_demo(
    tenant_id: uuid.UUID,
    db: Session = Depends(get_db),
):
    return DemoUserService.list_tenant_roles(db, tenant_id)


@router.post(
    "",
    response_model=DemoUserItem,
    status_code=status.HTTP_201_CREATED,
    summary="Create a demo login user with expiry duration",
    dependencies=[Depends(require_platform_admin)],
)
def create_demo_user(
    data: DemoUserCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin),
):
    item = DemoUserService.create_demo_user(db, data)
    AuditService.log(
        db,
        action="demo_user.created",
        scope="platform",
        category="iam",
        user=current_user,
        tenant_id=item.tenant_id,
        severity="info",
        entity_type="demo_user",
        entity_id=item.id,
        entity_name=item.email,
        summary=f"Created demo login '{item.email}' for '{item.tenant_name}' expiring {item.demo_expires_at.isoformat() if item.demo_expires_at else 'never'}",
        new_values={
            "email": item.email,
            "tenant_id": str(item.tenant_id),
            "role_name": item.role_name,
            "demo_expires_at": item.demo_expires_at.isoformat() if item.demo_expires_at else None,
        },
        status_code=201,
        commit=True,
    )
    return item


@router.patch(
    "/{user_id}",
    response_model=DemoUserItem,
    summary="Update demo user details or expiry duration",
    dependencies=[Depends(require_platform_admin)],
)
def update_demo_user(
    user_id: uuid.UUID,
    data: DemoUserUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin),
):
    existing = DemoUserService._get_demo_user_or_404(db, user_id)
    old_snap = {
        "first_name": existing.first_name,
        "last_name": existing.last_name,
        "role_id": str(existing.role_id),
        "is_active": existing.is_active,
        "demo_expires_at": existing.demo_expires_at.isoformat() if existing.demo_expires_at else None,
        "notes": existing.demo_notes,
    }
    item = DemoUserService.update_demo_user(db, user_id, data)
    new_snap = {
        "first_name": item.first_name,
        "last_name": item.last_name,
        "role_id": str(item.role_id),
        "is_active": item.is_active,
        "demo_expires_at": item.demo_expires_at.isoformat() if item.demo_expires_at else None,
        "notes": item.notes,
    }
    old_diff, new_diff = compute_diff(old_snap, new_snap)
    AuditService.log(
        db,
        action="demo_user.updated",
        scope="platform",
        category="iam",
        user=current_user,
        tenant_id=item.tenant_id,
        severity="info",
        entity_type="demo_user",
        entity_id=item.id,
        entity_name=item.email,
        summary=f"Updated demo login '{item.email}'",
        old_values=old_diff,
        new_values=new_diff,
        status_code=200,
        commit=True,
    )
    return item


@router.post(
    "/{user_id}/extend",
    response_model=DemoUserItem,
    summary="Extend demo user expiry duration",
    dependencies=[Depends(require_platform_admin)],
)
def extend_demo_user(
    user_id: uuid.UUID,
    data: DemoUserExtend,
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin),
):
    item = DemoUserService.extend_demo_user(db, user_id, data)
    AuditService.log(
        db,
        action="demo_user.extended",
        scope="platform",
        category="iam",
        user=current_user,
        tenant_id=item.tenant_id,
        severity="info",
        entity_type="demo_user",
        entity_id=item.id,
        entity_name=item.email,
        summary=f"Extended demo login '{item.email}' by {data.duration_value} {data.duration_unit}",
        new_values={
            "demo_expires_at": item.demo_expires_at.isoformat() if item.demo_expires_at else None,
            "is_active": item.is_active,
        },
        status_code=200,
        commit=True,
    )
    return item


@router.post(
    "/{user_id}/expire-now",
    response_model=DemoUserItem,
    summary="Immediately expire and revoke a demo user",
    dependencies=[Depends(require_platform_admin)],
)
def expire_demo_user_now(
    user_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin),
):
    item = DemoUserService.expire_now(db, user_id)
    AuditService.log(
        db,
        action="demo_user.expired",
        scope="platform",
        category="security",
        user=current_user,
        tenant_id=item.tenant_id,
        severity="warning",
        entity_type="demo_user",
        entity_id=item.id,
        entity_name=item.email,
        summary=f"Expired demo login '{item.email}' immediately",
        status_code=200,
        commit=True,
    )
    return item


@router.patch(
    "/{user_id}/status",
    response_model=DemoUserItem,
    summary="Activate or deactivate a demo user",
    dependencies=[Depends(require_platform_admin)],
)
def update_demo_user_status(
    user_id: uuid.UUID,
    data: DemoUserStatusUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin),
):
    item = DemoUserService.update_status(db, user_id, data.is_active)
    AuditService.log(
        db,
        action="demo_user.activated" if data.is_active else "demo_user.deactivated",
        scope="platform",
        category="iam",
        user=current_user,
        tenant_id=item.tenant_id,
        severity="info" if data.is_active else "warning",
        entity_type="demo_user",
        entity_id=item.id,
        entity_name=item.email,
        summary=f"{'Activated' if data.is_active else 'Deactivated'} demo login '{item.email}'",
        new_values={"is_active": data.is_active},
        status_code=200,
        commit=True,
    )
    return item


@router.post(
    "/{user_id}/reset-password",
    summary="Reset password for a demo user",
    dependencies=[Depends(require_platform_admin)],
)
def reset_demo_user_password(
    user_id: uuid.UUID,
    data: DemoUserPasswordReset,
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin),
):
    user = DemoUserService._get_demo_user_or_404(db, user_id)
    result = DemoUserService.reset_password(db, user_id, data)
    AuditService.log(
        db,
        action="demo_user.password_reset",
        scope="platform",
        category="security",
        user=current_user,
        tenant_id=user.tenant_id,
        severity="warning",
        entity_type="demo_user",
        entity_id=user.id,
        entity_name=user.email,
        summary=f"Platform admin reset password for demo login '{user.email}'",
        status_code=200,
        commit=True,
    )
    return result


@router.delete(
    "/{user_id}",
    summary="Delete an unused demo user",
    dependencies=[Depends(require_platform_admin)],
)
def delete_demo_user(
    user_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin),
):
    user = DemoUserService._get_demo_user_or_404(db, user_id)
    email = user.email
    tenant_id = user.tenant_id
    result = DemoUserService.delete_demo_user(db, user_id)
    AuditService.log(
        db,
        action="demo_user.deleted",
        scope="platform",
        category="iam",
        user=current_user,
        tenant_id=tenant_id,
        severity="warning",
        entity_type="demo_user",
        entity_id=user_id,
        entity_name=email,
        summary=f"Deleted demo login '{email}'",
        status_code=200,
        commit=True,
    )
    return result
