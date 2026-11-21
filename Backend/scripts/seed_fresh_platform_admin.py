import uuid
import sys
from pathlib import Path

# Add project root to sys.path
BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

from sqlalchemy import text
from core.database import SessionLocal
from core.security import hash_password
from models.user import User
from models.role import Role


def reset_and_seed():
    db = SessionLocal()
    try:
        print("Clearing all data from users, roles, tenants...")
        db.execute(text("TRUNCATE TABLE users, roles, tenants CASCADE;"))
        db.commit()

        print("Creating Platform Admin Role...")
        platform_role = Role(
            id=uuid.uuid4(),
            role_name="platform_admin",
            description="Global platform administrator",
            permissions={"manage_all": True},
            tenant_id=None,
            is_active=True
        )
        db.add(platform_role)
        db.flush()

        print("Creating Platform Admin User...")
        admin_user = User(
            id=uuid.uuid4(),
            first_name="Platform",
            last_name="Admin",
            email="admin@inaivia.com",
            password_hash=hash_password("admin@123"),
            tenant_id=None,
            role_id=platform_role.id,
            is_platform_admin=True,
            is_active=True,
            is_email_verified=True,
            must_change_password=False
        )
        db.add(admin_user)
        db.commit()

        print("\n========================================")
        print(" FRESH PLATFORM ADMIN SEEDED")
        print("========================================")
        print(f"Email    : {admin_user.email}")
        print(f"Password : admin@123")
        print(f"Role     : {platform_role.role_name}")
        print(f"User ID  : {admin_user.id}")
        print("========================================\n")

    except Exception as e:
        db.rollback()
        print(f"Error resetting database: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    reset_and_seed()
