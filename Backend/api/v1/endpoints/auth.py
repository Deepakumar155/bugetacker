from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from core.database import get_db
from core import get_current_user, validate_token
from core.security import security_scheme, verify_password, hash_password
from core.redis import redis_client
from core.rate_limiter import RateLimiter
from core.config import settings
from models.user import User
from schemas.user import UserLogin, UserResponse, UserLoginResponse, ChangePasswordRequest
from services.auth_service import authenticate_user

router = APIRouter()


def _build_user_response(user: User) -> UserResponse:
    user_response = UserResponse.model_validate(user)
    if user.tenant:
        user_response.tenant_slug = user.tenant.slug
        user_response.tenant_name = user.tenant.tenant_name
    user_response.must_reset_password = user.must_change_password
    if user.role:
        user_response.role = user.role.role_name
        user_response.permissions = dict(user.role.permissions or {}) if user.role.is_active else {}
    return user_response


@router.post(
    "/login",
    response_model=UserLoginResponse,
    dependencies=[
        Depends(
            RateLimiter(
                times=settings.RATE_LIMIT_AUTH_REQUESTS,
                seconds=settings.RATE_LIMIT_AUTH_WINDOW,
                scope="auth:login"
            )
        )
    ]
)
def login(data: UserLogin, db: Session = Depends(get_db)):
    user, token = authenticate_user(db, data.email, data.password)
    user_response = _build_user_response(user)

    return UserLoginResponse(
        access_token=token,
        token_type="bearer",
        user=user_response,
        is_platform_admin=user.is_platform_admin,
        tenant_slug=user_response.tenant_slug,
        must_reset_password=user.must_change_password
    )


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return _build_user_response(current_user)


@router.post("/change-password", status_code=status.HTTP_200_OK)
def change_password(
    data: ChangePasswordRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not verify_password(data.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect",
        )

    if data.current_password == data.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be different from your current password",
        )

    pwd = data.new_password
    if (
        not any(c.isupper() for c in pwd)
        or not any(c.islower() for c in pwd)
        or not any(c.isdigit() for c in pwd)
        or not any(not c.isalnum() for c in pwd)
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Password must contain uppercase, lowercase, digit and special character",
        )

    current_user.password_hash = hash_password(data.new_password)
    current_user.must_change_password = False
    db.commit()
    return {"message": "Password changed successfully"}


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
