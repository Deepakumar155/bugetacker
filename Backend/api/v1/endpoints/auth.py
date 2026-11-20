from fastapi import APIRouter, Depends
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from core.database import get_db
from core import get_current_user, validate_token
from core.security import security_scheme
from core.redis import redis_client
from models.user import User
from schemas.user import UserLogin, UserResponse, UserLoginResponse
from services.auth_service import authenticate_user

router = APIRouter()


@router.post("/login", response_model=UserLoginResponse)
def login(data: UserLogin, db: Session = Depends(get_db)):
    user, token = authenticate_user(db, data.email, data.password)
    return UserLoginResponse(
        access_token=token,
        token_type="bearer",
        user=UserResponse.model_validate(user)
    )


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return UserResponse.model_validate(current_user)


@router.post("/logout", status_code=200)
def logout(
    credentials: HTTPAuthorizationCredentials = Depends(security_scheme),
    current_user: User = Depends(get_current_user)
):
    payload = validate_token(credentials.credentials)
    if payload:
        jti = payload.get("jti")
        exp = payload.get("exp")
        if jti and exp:
            import time
            ttl = int(exp - time.time())
            if ttl > 0:
                try:
                    redis_client.setex(f"blacklist:{jti}", ttl, "revoked")
                except Exception:
                    pass

    return {"message": "Logged out successfully"}
