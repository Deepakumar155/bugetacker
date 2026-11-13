from sqlalchemy.orm import Session
from sqlalchemy import select 
from models.superadmin import SuperAdmin

def get_superadmin_by_email(db: Session, email: str):
    return db.scalar(
        select(SuperAdmin).where(SuperAdmin.email == email)
    )

