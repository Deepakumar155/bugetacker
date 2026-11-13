
from getpass import getpass

from sqlalchemy import select

from core.database import SessionLocal
from core.security import hash_password
from models.superadmin import SuperAdmin


def create_superadmin():
    db = SessionLocal()

    try:
        name = input("Enter admin name: ").strip()
        email = input("Enter admin email: ").strip().lower()

        password = getpass("Enter admin password: ")
        confirm_password = getpass("Confirm admin password: ")

        if not name or not email:
            print("Name and email are required.")
            return

        if password != confirm_password:
            print("Passwords do not match.")
            return

        if len(password) < 8:
            print("Password must contain at least 8 characters.")
            return

        existing_admin = db.scalar(
            select(SuperAdmin).where(
                SuperAdmin.email == email
            )
        )

        if existing_admin:
            print("An admin with this email already exists.")
            return

        admin = SuperAdmin(
            name=name,
            email=email,
            hashed_password=hash_password(password),
            is_active=True
        )

        db.add(admin)
        db.commit()
        db.refresh(admin)

        print(f"SuperAdmin created successfully! ID: {admin.id}")

    except Exception as e:
        db.rollback()
        print("Failed to create SuperAdmin:", e)

    finally:
        db.close()


if __name__ == "__main__":
    create_superadmin()
