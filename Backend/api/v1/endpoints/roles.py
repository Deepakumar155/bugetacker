from typing import List
from uuid import UUID
from fastapi import APIRouter, Depends, status, HTTPException
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import (
    get_current_user,
    get_current_tenant_id,
    require_any_permission,
    TENANT_ADMIN_ROLE_NAMES,
)
from models.user import User
from schemas.role import (
    PermissionGroup,
    RoleCreate,
    RoleUpdate,
    RoleResponse,
    UserRoleUpdate,
)
from services.role_service import RoleService
from services.audit_service import AuditService, compute_diff

router = APIRouter()


@router.get(
    "/permissions",
    response_model=List[PermissionGroup],
    summary="Get all available system permissions grouped by category",
)
def get_permissions(
    current_user: User = Depends(require_any_permission("admin", "role:read", "role:manage")),
):
    return RoleService.get_permission_catalog()


@router.get(
    "",
    response_model=List[RoleResponse],
    summary="List all accessible roles for the current tenant",
)
def list_roles(
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(
        require_any_permission(
            "admin",
            "role:read",
            "role:manage",
            "user:read",
            "user:create",
            "user:manage",
            "workflow:read",
            "workflow:manage",
            "approval:read",
            "approval:manage",
            "notification_rules:read",
            "notification_rules:manage",
        )
    ),
):
    return RoleService.list_roles(db=db, tenant_id=tenant_id)


@router.post(
    "",
    response_model=RoleResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a custom role for the tenant",
)
def create_role(
    data: RoleCreate,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "role:manage")),
):
    role = RoleService.create_role(db=db, data=data, tenant_id=tenant_id)
    AuditService.log(
        db,
        action="role.created",
        scope="tenant",
        category="iam",
        user=current_user,
        tenant_id=tenant_id,
        severity="info",
        entity_type="role",
        entity_id=role.id,
        entity_name=role.role_name,
        summary=f"Created role '{role.role_name}'",
        new_values={
            "role_name": role.role_name,
            "description": role.description,
            "permissions": role.permissions or {},
        },
        status_code=201,
        commit=True,
    )
    return role


@router.get(
    "/{role_id}",
    response_model=RoleResponse,
    summary="Get a role by ID",
)
def get_role(
    role_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(
        require_any_permission(
            "admin",
            "role:read",
            "role:manage",
            "user:read",
            "user:create",
            "user:manage",
            "workflow:read",
            "workflow:manage",
            "approval:read",
            "approval:manage",
            "notification_rules:read",
            "notification_rules:manage",
        )
    ),
):
    r = RoleService.get_role_by_id(db=db, role_id=role_id, tenant_id=tenant_id)
    # Count assigned users
    count = (
        db.query(User)
        .filter(User.tenant_id == tenant_id, User.role_id == r.id, User.is_active.is_(True))
        .count()
    )
    return RoleResponse(
        id=r.id,
        tenant_id=r.tenant_id,
        role_name=r.role_name,
        description=r.description,
        permissions=r.permissions or {},
        is_active=r.is_active,
        is_system=((r.role_name or "").strip().lower() in TENANT_ADMIN_ROLE_NAMES),
        users_count=count,
        created_at=r.created_at,
        updated_at=r.updated_at,
    )


@router.put(
    "/{role_id}",
    response_model=RoleResponse,
    summary="Update a custom tenant role",
)
def update_role(
    role_id: UUID,
    data: RoleUpdate,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "role:manage")),
):
    existing = RoleService.get_role_by_id(db=db, role_id=role_id, tenant_id=tenant_id)
    old_snap = {
        "role_name": existing.role_name,
        "description": existing.description,
        "permissions": dict(existing.permissions or {}),
    }
    updated = RoleService.update_role(
        db=db, role_id=role_id, data=data, tenant_id=tenant_id
    )
    new_snap = {
        "role_name": updated.role_name,
        "description": updated.description,
        "permissions": dict(updated.permissions or {}),
    }
    old_diff, new_diff = compute_diff(old_snap, new_snap)
    perms_changed = "permissions" in (new_diff or {})
    AuditService.log(
        db,
        action="role.updated",
        scope="tenant",
        category="iam",
        user=current_user,
        tenant_id=tenant_id,
        severity="warning" if perms_changed else "info",
        entity_type="role",
        entity_id=updated.id,
        entity_name=updated.role_name,
        summary=f"Updated role '{updated.role_name}'" + (" (permissions modified)" if perms_changed else ""),
        old_values=old_diff,
        new_values=new_diff,
        status_code=200,
        commit=True,
    )
    return updated


@router.delete(
    "/{role_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a custom tenant role",
)
def delete_role(
    role_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "role:manage")),
):
    existing = RoleService.get_role_by_id(db=db, role_id=role_id, tenant_id=tenant_id)
    role_name = existing.role_name
    RoleService.delete_role(db=db, role_id=role_id, tenant_id=tenant_id)
    AuditService.log(
        db,
        action="role.deleted",
        scope="tenant",
        category="iam",
        user=current_user,
        tenant_id=tenant_id,
        severity="warning",
        entity_type="role",
        entity_id=role_id,
        entity_name=role_name,
        summary=f"Deleted role '{role_name}'",
        old_values={"role_name": role_name},
        status_code=204,
        commit=True,
    )
    return None


@router.put(
    "/users/{user_id}/role",
    summary="Reassign a user's role",
)
def assign_user_role(
    user_id: UUID,
    body: UserRoleUpdate,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "user:manage", "role:manage")),
):
    target_user = db.query(User).filter(User.id == user_id, User.tenant_id == tenant_id).first()
    old_role_name = target_user.role.role_name if (target_user and target_user.role) else None
    user = RoleService.assign_user_role(
        db=db, user_id=user_id, new_role_id=body.role_id, tenant_id=tenant_id
    )
    new_role_name = user.role.role_name if user.role else "unknown"
    AuditService.log(
        db,
        action="role.assigned",
        scope="tenant",
        category="iam",
        user=current_user,
        tenant_id=tenant_id,
        severity="warning",
        entity_type="user",
        entity_id=user.id,
        entity_name=user.email,
        summary=f"Changed role for {user.email} from '{old_role_name}' to '{new_role_name}'",
        old_values={"role": old_role_name},
        new_values={"role": new_role_name},
        status_code=200,
        commit=True,
    )
    return {
        "id": user.id,
        "name": f"{user.first_name or ''} {user.last_name or ''}".strip() or user.email,
        "email": user.email,
        "role_id": user.role_id,
        "role": new_role_name,
    }
