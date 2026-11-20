from getpass import getpass
from sqlalchemy import select, func

from core.database import SessionLocal
from core.security import hash_password
from models.user import User
from models.role import Role

db = SessionLocal()

try:
    # Check existing Platform Admin
    existing = db.scalar(
        select(User).where(
            User.is_platform_admin.is_(True),
            User.tenant_id.is_(None)
        )
    )

    if existing:
        print("Platform Admin already exists")
        raise SystemExit

    # Get Platform Admin role
    role = db.scalar(
        select(Role).where(
            func.lower(Role.Role_name) == "platform_admin",
            Role.tenant_id.is_(None)
        )
    )

    if not role:
        role = Role(
            tenant_id=None,
            Role_name="platform_admin",
            description="Global platform administrator",
            permissions={"manage_all": True},
            is_active=True
        )
        db.add(role)
        db.flush()

    # Get credentials
    first_name = input("First name: ").strip()
    last_name = input("Last name: ").strip()
    email = input("Email: ").strip().lower()
    password = getpass("Password: ")
    confirm_password = getpass("Confirm password: ")

    if password != confirm_password:
        raise ValueError("Passwords do not match")

    if not all([first_name, last_name, email, password]):
        raise ValueError("All fields are required")

    # Create Platform Admin
    admin = User(
        tenant_id=None,
        first_name=first_name,
        last_name=last_name,
        email=email,
        password_hash=hash_password(password),
        role_id=role.id,
        is_platform_admin=True,
        is_active=True,
        is_email_verified=True,
        must_change_password=False
    )

    db.add(admin)
    db.commit()

    print("Platform Admin created successfully!")

except SystemExit:
    pass

except Exception as e:
    db.rollback()
    print("Error creating Platform Admin:", e)

finally:
    db.close()
