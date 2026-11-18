
from sqlalchemy.orm import Session
from sqlalchemy import select

from models.user import User
from models.role import Role


def get_superadmin_by_email(db: Session, email: str) -> User | None:

    statement = (
        select(User)
        .join(Role, User.role_id == Role.id)
        .where(
            User.email == email,
            User.user_type == "PLATFORM_ADMIN",
            User.tenant_id.is_(None),
            User.is_active.is_(True),
            Role.role_code == "PLATFORM_ADMIN",
            Role.tenant_id.is_(None),
            Role.is_active.is_(True)
        )
    )

    return db.scalar(statement)
