from typing import Tuple, Optional, List
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from core.security import verify_password, create_token
from repositories.user_repository import (
    get_users_by_email,
    get_platform_admin_by_email,
    get_user_by_tenant_and_email,
    get_role_name,
)
from repositories.tenant_repository import TenantRepository
from models import User
from schemas.user import TenantOption


def authenticate_user(
    db: Session,
    email: str,
    password: str,
    tenant_slug: Optional[str] = None
) -> Tuple[Optional[User], Optional[str], Optional[List[TenantOption]]]:
    clean_email = email.strip().lower()
    clean_slug = tenant_slug.strip().lower() if tenant_slug else None

    # Case 1: tenant_slug explicitly provided
    if clean_slug:
        if clean_slug in ("platform-admin", "platform", "superadmin", "super-admin"):
            user = get_platform_admin_by_email(db, clean_email)
            if not user or not verify_password(password, user.password_hash):
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid email or password"
                )
        else:
            tenant = TenantRepository.get_by_slug(db, clean_slug)
            if not tenant:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Tenant '{clean_slug}' not found"
                )
            if not tenant.is_active:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Tenant workspace is inactive"
                )

            user = get_user_by_tenant_and_email(db, tenant.id, clean_email)
            if not user or not verify_password(password, user.password_hash):
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid email or password"
                )

        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Account is inactive"
            )

        role_name = get_role_name(db, user.role_id)
        if role_name is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User role not found"
            )

        token = create_token(user.id, role_name, tenant_id=user.tenant_id)
        return user, token, None

    # Case 2: tenant_slug NOT provided
    users = get_users_by_email(db, clean_email)
    if not users:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    # Filter accounts with matching password
    matching_users = [u for u in users if verify_password(password, u.password_hash)]
    if not matching_users:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    # Filter active accounts
    active_matching_users = [
        u for u in matching_users
        if u.is_active and (u.is_platform_admin or (u.tenant and u.tenant.is_active))
    ]
    if not active_matching_users:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account or tenant workspace is inactive"
        )

    # Single matching account -> direct login
    if len(active_matching_users) == 1:
        user = active_matching_users[0]
        role_name = get_role_name(db, user.role_id)
        if role_name is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User role not found"
            )

        token = create_token(user.id, role_name, tenant_id=user.tenant_id)
        return user, token, None

    # Multiple matching accounts across tenants -> return tenant selection
    available_tenants: List[TenantOption] = []
    for u in active_matching_users:
        if u.is_platform_admin:
            available_tenants.append(
                TenantOption(
                    tenant_id=u.id,
                    tenant_name="Platform Administration",
                    slug="platform-admin"
                )
            )
        elif u.tenant:
            available_tenants.append(
                TenantOption(
                    tenant_id=u.tenant.id,
                    tenant_name=u.tenant.tenant_name,
                    slug=u.tenant.slug
                )
            )

    return None, None, available_tenants
