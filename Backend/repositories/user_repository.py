from typing import Optional
import uuid
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from models import User,Role
from schemas.user import UserCreate


def get_user_by_email(db: Session, email: str) -> Optional[User]:
    clean_email = email.strip().lower()
    return db.scalar(
        select(User).where(func.lower(User.email) == clean_email)
    )


def get_user_by_id(db: Session, user_id: int) -> Optional[User]:
    return db.scalar(
        select(User).where(User.id == user_id)
    )


def create_user(db: Session, user_data: UserCreate) -> User:
    user = User(
        first_name=user_data.first_name,
        last_name=user_data.last_name,
        username=user_data.username,
        email=user_data.email.strip().lower(),
        phone_number=user_data.phone_number,
        password_hash=user_data.password,
        role_id=user_data.role_id,
        designation_id=user_data.designation_id
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user

def get_RoleName(db: Session, role_id: uuid.UUID) -> str | None:

    role_name = db.scalar(
        select(Role.Role_name)
        .join(User, User.role_id == Role.id)
        .where(User.role_id == role_id)
    )

    return role_name