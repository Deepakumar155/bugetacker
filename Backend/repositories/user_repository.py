from typing import Optional
import uuid
from sqlalchemy import select, func
from sqlalchemy.orm import Session

from core.security import hash_password
from models import User, Role
from schemas.user import UserCreate


def get_user_by_email(db: Session, email: str) -> Optional[User]:
    clean_email = email.strip().lower()
    return db.scalar(
        select(User).where(func.lower(User.email) == clean_email)
    )


def get_users_by_email(db: Session, email: str) -> list[User]:
    clean_email = email.strip().lower()
    return list(
        db.scalars(
            select(User).where(func.lower(User.email) == clean_email)
        ).all()
    )


def get_platform_admin_by_email(db: Session, email: str) -> Optional[User]:
    clean_email = email.strip().lower()
    return db.scalar(
        select(User).where(
            User.is_platform_admin.is_(True),
            func.lower(User.email) == clean_email
        )
    )


def get_user_by_tenant_and_email(db: Session, tenant_id: uuid.UUID, email: str) -> Optional[User]:
    clean_email = email.strip().lower()
    return db.scalar(
        select(User).where(
            User.tenant_id == tenant_id,
            func.lower(User.email) == clean_email
        )
    )


def get_user_by_id(db: Session, user_id: uuid.UUID) -> Optional[User]:
    return db.scalar(
        select(User).where(User.id == user_id)
    )


def create_user(db: Session, user_data: UserCreate) -> User:
    user = User(
        first_name=user_data.first_name,
        last_name=user_data.last_name,
        email=user_data.email.strip().lower(),
        phone_number=user_data.phone_number,
        password_hash=hash_password(user_data.password),
        role_id=user_data.role_id,
        tenant_id=user_data.tenant_id,
        is_platform_admin=user_data.is_platform_admin,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def get_role_name(db: Session, role_id: uuid.UUID) -> str | None:
    return db.scalar(
        select(Role.role_name).where(Role.id == role_id)
    )


# Backward compatibility alias
get_RoleName = get_role_name
