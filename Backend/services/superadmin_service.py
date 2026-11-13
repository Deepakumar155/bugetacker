from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from core import hash_password,verify_password,create_token
from repositories import get_superadmin_by_email

def authenticate_superadmin(db: Session,email: str,password: str):
    sadmin = get_superadmin_by_email(db, email)

    if sadmin is None or not verify_password(
        password, sadmin.hashed_password
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password"
        )

    if not sadmin.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Super Admin account is inactive"
        )

    
    token = create_token(sadmin.id,"SuperAdmin")

    return sadmin,token