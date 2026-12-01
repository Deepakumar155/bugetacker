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
from services.audit_service import AuditService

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
    try:
        user, token = authenticate_user(db, data.email, data.password)
    except HTTPException as exc:
        clean_email = data.email.strip().lower()
        matched_user = db.query(User).filter(User.email == clean_email).first()
        AuditService.log(
            db,
            action="auth.login_failed",
            scope="platform" if (matched_user and matched_user.is_platform_admin) or not (matched_user and matched_user.tenant_id) else "tenant",
            category="auth",
            tenant_id=matched_user.tenant_id if matched_user else None,
            username=clean_email,
            actor_type="platform_admin" if (matched_user and matched_user.is_platform_admin) else "tenant_user",
            severity="warning",
            status="failure",
            entity_type="user",
            entity_id=matched_user.id if matched_user else None,
            entity_name=clean_email,
            summary=f"Failed login attempt for {clean_email}: {exc.detail}",
            status_code=exc.status_code,
            commit=True,
        )
        raise

    user_response = _build_user_response(user)
    AuditService.log(
        db,
        action="auth.login",
        scope="platform" if user.is_platform_admin else "tenant",
        category="auth",
        user=user,
        severity="info",
        status="success",
        entity_type="user",
        entity_id=user.id,
        entity_name=user.email,
        summary=f"User {user.email} signed in",
        status_code=status.HTTP_200_OK,
        commit=True,
    )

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
    AuditService.log(
        db,
        action="auth.password_changed",
        scope="platform" if current_user.is_platform_admin else "tenant",
        category="security",
        user=current_user,
        severity="warning",
        status="success",
        entity_type="user",
        entity_id=current_user.id,
        entity_name=current_user.email,
        summary=f"User {current_user.email} changed their password",
        status_code=status.HTTP_200_OK,
    )
    db.commit()
    return {"message": "Password changed successfully"}


@router.post("/logout", status_code=200)
def logout(
    credentials: HTTPAuthorizationCredentials = Depends(security_scheme),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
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

    AuditService.log(
        db,
        action="auth.logout",
        scope="platform" if current_user.is_platform_admin else "tenant",
        category="auth",
        user=current_user,
        severity="info",
        status="success",
        entity_type="user",
        entity_id=current_user.id,
        entity_name=current_user.email,
        summary=f"User {current_user.email} signed out",
        status_code=status.HTTP_200_OK,
        commit=True,
    )

    return {"message": "Logged out successfully"}
