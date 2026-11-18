import uuid

from sqlalchemy import select

from core.database import SessionLocal
from models.role import Role


def create_platform_admin_role():
    db = SessionLocal()

    try:
        role = db.scalar(
            select(Role).where(
                Role.tenant_id.is_(None),
                Role.Role_name == "platform_admin"
            )
        )

        if role:
            print("Platform Admin role already exists.")
            return

        role = Role(
            id=uuid.uuid4(),
            Role_name="platform_admin",
            description="Global platform administrator",
            permissions={"manage_all": True},
            tenant_id=None,
            is_active=True,
        )

        db.add(role)
        db.commit()

        print("Platform Admin role created successfully.")

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()


if __name__ == "__main__":
    create_platform_admin_role()
    