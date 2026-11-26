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
    return RoleService.create_role(db=db, data=data, tenant_id=tenant_id)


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
    return RoleService.update_role(
        db=db, role_id=role_id, data=data, tenant_id=tenant_id
    )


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
    RoleService.delete_role(db=db, role_id=role_id, tenant_id=tenant_id)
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
    user = RoleService.assign_user_role(
        db=db, user_id=user_id, new_role_id=body.role_id, tenant_id=tenant_id
    )
    return {
        "id": user.id,
        "name": f"{user.first_name or ''} {user.last_name or ''}".strip() or user.email,
        "email": user.email,
        "role_id": user.role_id,
        "role": user.role.role_name if user.role else "unknown",
    }
