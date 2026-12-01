from typing import Tuple
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from core.security import verify_password, create_token, is_demo_user_expired
from repositories.user_repository import (
    get_users_by_email,
    get_role_name,
)
from models import User


def authenticate_user(
    db: Session,
    email: str,
    password: str
) -> Tuple[User, str]:
    clean_email = email.strip().lower()

    # Find users matching email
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

    # Pick active user account
    active_users = [
        u for u in matching_users
        if u.is_active and (u.is_platform_admin or (u.tenant and u.tenant.is_active))
    ]
    if not active_users:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account or tenant workspace is inactive"
        )

    valid_users = [
        u for u in active_users
        if not is_demo_user_expired(u.is_demo, u.demo_expires_at)
    ]
    if not valid_users:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Demo account has expired. Please contact your platform administrator."
        )

    user = valid_users[0]

    role_name = get_role_name(db, user.role_id)
    if role_name is None or (not user.is_platform_admin and user.role is not None and not user.role.is_active):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User role not found or inactive"
        )

    token = create_token(
        user.id,
        role_name,
        tenant_id=user.tenant_id,
        expires_at=user.demo_expires_at if user.is_demo else None,
    )
    return user, token
