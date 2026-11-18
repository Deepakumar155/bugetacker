from typing import Tuple
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from core.security import verify_password, create_token
from repositories import get_user_by_email, get_RoleName
from models import User

def authenticate_user(db: Session, email: str, password: str) -> Tuple[User, str]:
    user = get_user_by_email(db, email)

    if user is None or not verify_password(password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is inactive"
        )
    role_name = get_RoleName(db, user.role_id)

    if role_name is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User role not found"
        )

    token = create_token(user.id, role_name)
    return user, token
