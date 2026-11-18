
from core.database import SessionLocal
from core.security import hash_password

from models.user import User
from models.role import Role

from getpass import getpass
db = SessionLocal()

try:
    # Check existing Platform Admin
    existing = db.query(User).filter(
        User.user_type == "PLATFORM_ADMIN",
        User.tenant_id.is_(None)
    ).first()

    if existing:
        print("Platform Admin already exists")
        raise SystemExit

    # Get Platform Admin role
    role = db.query(Role).filter(
        Role.role_code == "PLATFORM_ADMIN",
        Role.tenant_id.is_(None)
    ).first()

    if not role:
        role = Role(
            tenant_id=None,
            role_name="Platform Admin",
            role_code="PLATFORM_ADMIN",
            description="Global platform administrator",
            is_system_role=True,
            is_active=True
        )
        db.add(role)
        db.flush()

    # Get credentials
    first_name = input("First name: ").strip()
    username = input("Username: ").strip()
    email = input("Email: ").strip()
    password = getpass("Password: ")
    confirm_password = getpass("Confirm password: ")

    if password != confirm_password:
      raise ValueError("Passwords do not match")

    if not all([first_name, username, email, password]):
        raise ValueError("All fields are required")

    # Create Platform Admin
    admin = User(
        tenant_id=None,
        first_name=first_name,
        username=username,
        email=email,
        password_hash=hash_password(password),
        role_id=role.id,
        user_type="PLATFORM_ADMIN",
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
