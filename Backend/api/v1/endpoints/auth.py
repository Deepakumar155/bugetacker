from fastapi import APIRouter, Depends
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from core.database import get_db
from core import get_current_user, validate_token
from core.security import security_scheme
from core.redis import redis_client
from core.rate_limiter import RateLimiter
from core.config import settings
from models.user import User
from schemas.user import UserLogin, UserResponse, UserLoginResponse
from services.auth_service import authenticate_user

router = APIRouter()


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
    user, token, available_tenants = authenticate_user(
        db, data.email, data.password, data.tenant_slug
    )

    if available_tenants:
        return UserLoginResponse(
            requires_tenant_selection=True,
            available_tenants=available_tenants,
            message="Multiple accounts found for this email. Please provide tenant_slug to sign in."
        )

    tenant_slug = user.tenant.slug if user.tenant else None
    tenant_name = user.tenant.tenant_name if user.tenant else None

    user_response = UserResponse.model_validate(user)
    user_response.tenant_slug = tenant_slug
    user_response.tenant_name = tenant_name
    user_response.must_reset_password = user.must_change_password

    return UserLoginResponse(
        access_token=token,
        token_type="bearer",
        user=user_response,
        tenant_slug=tenant_slug,
        must_reset_password=user.must_change_password,
        requires_tenant_selection=False
    )


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    user_response = UserResponse.model_validate(current_user)
    if current_user.tenant:
        user_response.tenant_slug = current_user.tenant.slug
        user_response.tenant_name = current_user.tenant.tenant_name
    user_response.must_reset_password = current_user.must_change_password
    return user_response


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
