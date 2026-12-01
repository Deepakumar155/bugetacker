"""
Users API endpoints — Tenant-scoped user management.
Provides list, create, update-status and tenant usage for the tenant admin.
"""
from typing import Optional
from uuid import UUID
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from sqlalchemy import or_, func

from core.database import get_db
from core.cache import cache_delete, revoke_user_tokens
from core.dependencies import (
    get_current_user,
    get_current_tenant_id,
    require_any_permission,
    TENANT_ADMIN_ROLE_NAMES,
)
from core.security import hash_password
from models.user import User
from models.role import Role
from models.tenant import Tenant
from schemas.user import UserResponse
from services.audit_service import AuditService, compute_diff

router = APIRouter()


# ── helpers ──────────────────────────────────────────────────────────────────

def _user_to_dict(u: User) -> dict:
    return {
        "id": u.id,
        "first_name": u.first_name or "",
        "last_name": u.last_name or "",
        "name": f"{u.first_name or ''} {u.last_name or ''}".strip() or u.email,
        "email": u.email,
        "phone": u.phone_number,
        "role": u.role.role_name if u.role else "unknown",
        "permissions": (u.role.permissions or {}) if (u.role and u.role.is_active) else {},
        "is_active": u.is_active,
        "is_demo": bool(u.is_demo),
        "demo_expires_at": u.demo_expires_at.isoformat() if u.demo_expires_at else None,
        "created_at": u.created_at.isoformat(),
    }


def _is_admin_role(role: Optional[Role]) -> bool:
    if not role:
        return False
    role_name = (role.role_name or "").strip().lower()
    perms = role.permissions or {}
    return role_name in TENANT_ADMIN_ROLE_NAMES or perms.get("admin") is True or perms.get("*") is True


def _count_active_admins(db: Session, tenant_id: UUID) -> int:
    tenant_roles = db.query(Role).filter(Role.tenant_id == tenant_id).all()
    admin_role_ids = [r.id for r in tenant_roles if _is_admin_role(r)]
    if not admin_role_ids:
        return 0
    return (
        db.query(User)
        .filter(
            User.tenant_id == tenant_id,
            User.role_id.in_(admin_role_ids),
            User.is_active.is_(True),
        )
        .count()
    )


def _ensure_admin_quota(
    db: Session,
    tenant_id: UUID,
    tenant: Optional[Tenant] = None,
    allow_non_admin_hint: bool = False,
) -> None:
    if tenant is None:
        tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    if tenant and tenant.max_admins and tenant.max_admins > 0:
        admin_count = _count_active_admins(db, tenant_id)
        if admin_count >= tenant.max_admins:
            hint = "Choose a non-admin role or ask" if allow_non_admin_hint else "Ask"
            raise HTTPException(
                status_code=400,
                detail=f"Admin limit reached ({admin_count}/{tenant.max_admins}). {hint} your platform administrator to increase max admins.",
            )


# ── routes ───────────────────────────────────────────────────────────────────

@router.get("/tenant/usage")
def get_tenant_usage(
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "user:read", "user:create", "user:manage")),
):
    """Return usage counters: how many users / admins this tenant has vs the limits."""
    tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")

    total_users = db.query(User).filter(
        User.tenant_id == tenant_id,
        User.is_active.is_(True),
    ).count()

    admin_count = _count_active_admins(db, tenant_id)

    return {
        "users_used": total_users,
        "users_limit": tenant.max_employees or 0,
        "admins_used": admin_count,
        "admins_limit": tenant.max_admins or 0,
    }


@router.get("/users")
def list_users(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=500),
    search: Optional[str] = Query(None),
    role: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(
        require_any_permission(
            "admin",
            "user:read",
            "user:create",
            "user:manage",
            "team:create",
            "team:update",
            "team:manage",
            "timesheet:approve",
            "timesheet:manage",
            "test_runs:create",
            "test_runs:update",
            "test_runs:execute",
            "approval:read",
            "approval:manage",
        )
    ),
):
    q = db.query(User).filter(User.tenant_id == tenant_id)

    if search:
        q = q.filter(
            or_(
                User.first_name.ilike(f"%{search}%"),
                User.last_name.ilike(f"%{search}%"),
                User.email.ilike(f"%{search}%"),
            )
        )

    if role and role != "all":
        # Join with roles and filter by role_name
        q = q.join(Role, User.role_id == Role.id).filter(
            func.lower(Role.role_name).contains(role.lower())
        )

    if status_filter and status_filter != "all":
        is_active = status_filter == "active"
        q = q.filter(User.is_active == is_active)

    total = q.count()
    offset = (page - 1) * limit
    users = q.order_by(User.created_at.desc()).offset(offset).limit(limit).all()

    return {
        "items": [_user_to_dict(u) for u in users],
        "total": total,
        "page": page,
        "limit": limit,
    }


@router.post("/users", status_code=status.HTTP_201_CREATED)
def create_user(
    body: dict,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "user:create", "user:manage")),
):
    """Create a new tenant user. Looks up or creates a matching role for this tenant."""
    email = (body.get("email") or "").strip().lower()
    first_name = (body.get("first_name") or "").strip()
    last_name = (body.get("last_name") or "").strip()
    phone = body.get("phone") or body.get("phone_number") or None
    role_name = (body.get("role") or "developer").strip()
    temp_password = body.get("temporary_password") or body.get("password") or "Change@12345"
    require_reset = body.get("require_password_reset", True)

    if not email:
        raise HTTPException(status_code=422, detail="Email is required")
    if not first_name:
        raise HTTPException(status_code=422, detail="First name is required")

    # Check email uniqueness within tenant
    existing = db.query(User).filter(
        User.tenant_id == tenant_id,
        func.lower(User.email) == email.lower(),
    ).first()
    if existing:
        raise HTTPException(status_code=409, detail="A user with this email already exists in this tenant")

    tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    if tenant and tenant.max_employees and tenant.max_employees > 0:
        total_users = db.query(User).filter(
            User.tenant_id == tenant_id,
            User.is_active.is_(True),
        ).count()
        if total_users >= tenant.max_employees:
            raise HTTPException(
                status_code=400,
                detail=f"User limit reached ({total_users}/{tenant.max_employees}). Contact your platform administrator to increase it.",
            )

    # Find or create the matching role specifically for this tenant
    role = db.query(Role).filter(
        Role.tenant_id == tenant_id,
        func.lower(Role.role_name) == role_name.lower(),
    ).first()

    target_is_admin = _is_admin_role(role) if role else (role_name.strip().lower() in TENANT_ADMIN_ROLE_NAMES)
    if target_is_admin:
        _ensure_admin_quota(db, tenant_id, tenant=tenant, allow_non_admin_hint=True)

    if not role:
        clean_role = role_name.strip().lower()
        if clean_role in ("platform_admin", "superadmin", "super_admin", "platform admin", "super admin", "platform_administrator", "admin", "tenant_admin", "tenant admin"):
            raise HTTPException(status_code=400, detail=f"'{role_name}' is a reserved system role name.")
        # Create a new tenant role dynamically
        role = Role(
            role_name=role_name.strip().capitalize(),
            tenant_id=tenant_id,
            permissions={},
            is_active=True,
        )
        db.add(role)
        db.flush()

    new_user = User(
        first_name=first_name,
        last_name=last_name,
        email=email,
        password_hash=hash_password(temp_password),
        phone_number=phone,
        tenant_id=tenant_id,
        role_id=role.id,
        is_active=True,
        is_platform_admin=False,
        is_email_verified=False,
        must_change_password=require_reset,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    cache_delete(f"cache:roles:{tenant_id}")

    AuditService.log(
        db,
        action="user.created",
        scope="tenant",
        category="iam",
        user=current_user,
        tenant_id=tenant_id,
        severity="info",
        entity_type="user",
        entity_id=new_user.id,
        entity_name=new_user.email,
        summary=f"Created user {new_user.email} with role '{role.role_name}'",
        new_values={
            "email": new_user.email,
            "first_name": new_user.first_name,
            "last_name": new_user.last_name,
            "role": role.role_name,
        },
        status_code=201,
        commit=True,
    )

    return _user_to_dict(new_user)


@router.put("/users/{user_id}")
def update_user(
    user_id: UUID,
    body: dict,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "user:manage")),
):
    """Edit user profile: first_name, last_name, phone, role."""
    user = db.query(User).filter(User.id == user_id, User.tenant_id == tenant_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    old_snap = {
        "first_name": user.first_name,
        "last_name": user.last_name,
        "phone_number": user.phone_number,
        "role": user.role.role_name if user.role else None,
    }

    if "first_name" in body and body["first_name"]:
        user.first_name = body["first_name"].strip()
    if "last_name" in body:
        user.last_name = (body.get("last_name") or "").strip()
    if "phone_number" in body:
        user.phone_number = body.get("phone_number") or None

    if "role_id" in body and body["role_id"]:
        role = db.query(Role).filter(
            Role.id == body["role_id"],
            Role.tenant_id == tenant_id,
            Role.is_active.is_(True),
        ).first()
        if not role:
            raise HTTPException(status_code=404, detail="Active role not found in this workspace")
        if role.id != user.role_id and user.is_active and _is_admin_role(role) and not _is_admin_role(user.role):
            _ensure_admin_quota(db, tenant_id)
        user.role_id = role.id

    db.commit()
    db.refresh(user)
    cache_delete(f"cache:roles:{tenant_id}")
    new_snap = {
        "first_name": user.first_name,
        "last_name": user.last_name,
        "phone_number": user.phone_number,
        "role": user.role.role_name if user.role else None,
    }
    old_diff, new_diff = compute_diff(old_snap, new_snap)
    AuditService.log(
        db,
        action="user.updated",
        scope="tenant",
        category="iam",
        user=current_user,
        tenant_id=tenant_id,
        severity="info",
        entity_type="user",
        entity_id=user.id,
        entity_name=user.email,
        summary=f"Updated user {user.email}",
        old_values=old_diff,
        new_values=new_diff,
        status_code=200,
        commit=True,
    )
    if not target_active:
        revoke_user_tokens(user.id)
    return _user_to_dict(user)


@router.post("/users/{user_id}/reset-password")
def reset_user_password(
    user_id: UUID,
    body: dict,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "user:manage")),
):
    """Reset user password and require change on next login."""
    user = db.query(User).filter(User.id == user_id, User.tenant_id == tenant_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    new_password = (body.get("new_password") or "").strip()
    if not new_password or len(new_password) < 6:
        raise HTTPException(status_code=422, detail="new_password must be at least 6 characters")

    user.password_hash = hash_password(new_password)
    user.must_change_password = True
    db.commit()
    revoke_user_tokens(user.id)
    AuditService.log(
        db,
        action="user.password_reset",
        scope="tenant",
        category="security",
        user=current_user,
        tenant_id=tenant_id,
        severity="warning",
        entity_type="user",
        entity_id=user.id,
        entity_name=user.email,
        summary=f"Admin reset password for user {user.email}",
        status_code=200,
        commit=True,
    )
    return {"message": f"Password reset successfully for {user.email}"}


@router.patch("/users/{user_id}/status")
def update_user_status(
    user_id: UUID,
    body: dict,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "user:manage")),
):
    user = db.query(User).filter(User.id == user_id, User.tenant_id == tenant_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot change your own status")

    is_active = body.get("is_active")
    if is_active is None:
        raise HTTPException(status_code=422, detail="is_active field is required")

    target_active = bool(is_active)
    if target_active and not user.is_active:
        tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
        if tenant and tenant.plan and tenant.plan.max_employees:
            active_count = db.query(User).filter(User.tenant_id == tenant_id, User.is_active.is_(True)).count()
            if active_count >= tenant.plan.max_employees:
                raise HTTPException(
                    status_code=403,
                    detail=f"Employee limit ({tenant.plan.max_employees}) reached for your subscription plan.",
                )
        if user.role and _is_admin_role(user.role):
            _ensure_admin_quota(db, tenant_id, tenant=tenant)

    user.is_active = target_active
    db.commit()
    db.refresh(user)
    cache_delete(f"cache:roles:{tenant_id}")
    if not target_active:
        revoke_user_tokens(user.id)
    AuditService.log(
        db,
        action="user.activated" if target_active else "user.deactivated",
        scope="tenant",
        category="iam",
        user=current_user,
        tenant_id=tenant_id,
        severity="info" if target_active else "warning",
        entity_type="user",
        entity_id=user.id,
        entity_name=user.email,
        summary=f"{'Activated' if target_active else 'Deactivated'} user {user.email}",
        old_values={"is_active": not target_active},
        new_values={"is_active": target_active},
        status_code=200,
        commit=True,
    )
    return _user_to_dict(user)
