
from core.database import SessionLocal
from models.role import Role


db = SessionLocal()

try:
    existing_role = (
        db.query(Role)
        .filter(
            Role.role_code == "TENANT_ADMIN",
            Role.tenant_id.is_(None)
        )
        .first()
    )

    if existing_role:
        print("TENANT_ADMIN role already exists")

    else:
        role = Role(
            tenant_id=None,
            role_name="Tenant Admin",
            role_code="TENANT_ADMIN",
            description="Administrator of a tenant",
            is_system_role=True,
            is_active=True
        )

        db.add(role)
        db.commit()

        print("TENANT_ADMIN role created successfully")

except Exception as e:
    db.rollback()
    print("Error:", e)

finally:
    db.close()
