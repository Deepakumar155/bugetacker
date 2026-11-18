
from sqlalchemy.orm import Session

from repositories.superadmin_repository import get_superadmin_by_email
from core.security import verify_password, create_token


def authenticate_superadmin(db: Session, email: str, password: str):

    # 1. Find Platform Admin
    user = get_superadmin_by_email(db, email)

    if not user:
        return None, None

    # 2. Verify password
    if not verify_password(password, user.password_hash):
        return None, None

    # 3. Generate JWT token
    token = create_token(
        user_id=user.id,
        role="PLATFORM_ADMIN"
    )

    return user, token
