from core.database import SessionLocal
from sqlalchemy import text

db = SessionLocal()
try:
    res = db.execute(text("UPDATE roles SET permissions = '{\"admin\": true, \"*\": true}'::jsonb WHERE lower(role_name) IN ('admin', 'tenant_admin');"))
    db.commit()
    print(f"Updated {res.rowcount} admin roles with full permissions.")
finally:
    db.close()
