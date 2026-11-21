from sqlalchemy import select, func
from core.database import SessionLocal
from models.role import Role

db = SessionLocal()

try:
    existing_role = db.scalar(
        select(Role).where(
            func.lower(Role.role_name) == "tenant_admin",
            Role.tenant_id.is_(None)
        )
    )

    if existing_role:
        print("tenant_admin global role already exists")
    else:
        role = Role(
            tenant_id=None,
            role_name="tenant_admin",
            description="Default tenant administrator role",
            permissions={"admin": True},
            is_active=True
        )

        db.add(role)
        db.commit()

        print("tenant_admin role created successfully")

except Exception as e:
    db.rollback()
    print("Error:", e)

finally:
    db.close()
