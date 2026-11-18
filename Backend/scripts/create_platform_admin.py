
import sys
from pathlib import Path
from getpass import getpass

from pydantic import ValidationError
from sqlalchemy import select, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from pwdlib import PasswordHash

# Add project root to Python path
BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

from core.database import SessionLocal
from models.user import User
from models.role import Role
from schemas.user import UserCreate


# Password hashing
password_hasher = PasswordHash.recommended()


def register_platform_admin(db: Session):

    print("\n========================================")
    print("       PLATFORM ADMIN REGISTRATION")
    print("========================================\n")

    # 1. Check whether a Platform Admin already exists
    existing_admin = db.scalar(
        select(User.id).where(
            User.is_platform_admin.is_(True)
        ).limit(1)
    )

    if existing_admin:
        print("A Platform Admin already exists.")
        print("Registration cancelled.")
        return

    # 2. Get registration details
    username = input("Username: ").strip()
    email = input("Email: ").strip().lower()

    password = getpass("Password: ")
    confirm_password = getpass("Confirm password: ")

    # 3. Confirm password
    if password != confirm_password:
        print("\nError: Passwords do not match.")
        return

    # 4. Find the global Platform Admin role
    platform_role = db.scalar(
        select(Role).where(
            func.lower(Role.Role_name) == "platform_admin",
            Role.tenant_id.is_(None),
            Role.is_active.is_(True)
        )
    )

    if platform_role is None:
        print("\nError: Global Platform Admin role not found.")
        print("Please create the role before running this script.")
        return

    # 5. Validate registration data
    try:
        user_data = UserCreate(
            username=username,
            email=email,
            password=password,
            role_id=platform_role.id,
            tenant_id=None,
            is_platform_admin=True
        )

    except ValidationError as error:
        print("\nValidation Error:")
        print(error)
        return

    # 6. Check duplicate username
    existing_username = db.scalar(
        select(User.id).where(
            func.lower(User.username) == user_data.username.lower()
        )
    )

    if existing_username:
        print("\nError: Username already exists.")
        return

    # 7. Check duplicate email
    existing_email = db.scalar(
        select(User.id).where(
            func.lower(User.email) == str(user_data.email).lower()
        )
    )

    if existing_email:
        print("\nError: Email already exists.")
        return

    # 8. Hash password
    hashed_password = password_hasher.hash(user_data.password)

    # 9. Create Platform Admin user
    admin = User(
        username=user_data.username,
        email=str(user_data.email),
        password_hash=hashed_password,
        tenant_id=None,
        role_id=platform_role.id,
        is_platform_admin=True,
        is_active=True,
        is_email_verified=False
    )

    # 10. Save user to database
    try:

        db.add(admin)
        db.commit()
        db.refresh(admin)

        print("\n========================================")
        print("   PLATFORM ADMIN CREATED SUCCESSFULLY")
        print("========================================")

        print(f"User ID : {admin.id}")
        print(f"Username: {admin.username}")
        print(f"Email   : {admin.email}")
        print(f"Role    : {platform_role.Role_name}")
        print(f"Tenant  : {admin.tenant_id}")
        print(f"Active  : {admin.is_active}")

        print("========================================")

    except IntegrityError:
        db.rollback()
        print("\nRegistration failed: Duplicate username or email.")

    except Exception as error:
        db.rollback()
        print(f"\nRegistration failed: {error}")


def main():

    db = SessionLocal()

    try:
        register_platform_admin(db)

    finally:
        db.close()


if __name__ == "__main__":
    main()
