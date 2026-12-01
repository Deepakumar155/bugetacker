from typing import Optional, List
from uuid import UUID

from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session, joinedload

from core.database import get_db
from core.security import validate_token, is_demo_user_expired
from models.user import User
from models.tenant import Tenant
from core.redis import redis_client
from core.cache import is_token_revoked_for_user

bearer_scheme = HTTPBearer()


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:

    payload = validate_token(credentials.credentials)

    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token"
        )

    jti = payload.get("jti")

    try:
        if jti and redis_client.exists(f"blacklist:{jti}"):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token has been revoked. Please login again."
            )
        if is_token_revoked_for_user(payload.get("sub"), payload.get("iat")):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session has been invalidated. Please login again."
            )
    except HTTPException:
        raise
    except Exception:
        pass

    try:
        user_id = UUID(payload["sub"])
    except (ValueError, TypeError, KeyError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid user token"
        )

    user = (
        db.query(User)
        .options(joinedload(User.role), joinedload(User.tenant))
        .filter(User.id == user_id, User.is_active.is_(True))
        .first()
    )

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found or inactive",
        )

    if is_demo_user_expired(user.is_demo, user.demo_expires_at):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Demo access has expired. Please contact your platform administrator.",
        )

    return user


def require_platform_admin(
    current_user: User = Depends(get_current_user)
) -> User:

    if not current_user.is_platform_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Platform Admin can perform this action"
        )

    return current_user


def get_current_tenant_id(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    x_tenant_id: Optional[str] = Header(None, alias="X-Tenant-ID")
) -> UUID:
    """
    Extracts and validates the tenant ID for the current request context.
    - Standard Tenant Users:
      * Bound strictly to current_user.tenant_id.
      * Verifies that the tenant exists and is_active is True.
      * If X-Tenant-ID header is provided, it must match current_user.tenant_id;
        mismatched headers are rejected with 403 Forbidden.
    - Platform Administrators:
      * Not statically bound to a single tenant.
      * Must supply X-Tenant-ID header when accessing tenant-scoped endpoints.
      * The target tenant is validated for existence and active status.
    """
    if current_user.tenant_id:
        tenant = current_user.tenant
        if not tenant:
            tenant = db.query(Tenant).filter(Tenant.id == current_user.tenant_id).first()

        if not tenant or not tenant.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Tenant workspace is inactive or disabled"
            )

        if x_tenant_id:
            try:
                header_tenant_id = UUID(x_tenant_id)
                if header_tenant_id != current_user.tenant_id:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="Cross-tenant access forbidden: Cannot operate on another tenant"
                    )
            except (ValueError, TypeError):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Invalid X-Tenant-ID header format"
                )

        return current_user.tenant_id

    if current_user.is_platform_admin:
        if x_tenant_id:
            try:
                target_tenant_id = UUID(x_tenant_id)
            except (ValueError, TypeError):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Invalid X-Tenant-ID header format"
                )

            tenant = db.query(Tenant).filter(Tenant.id == target_tenant_id).first()
            if not tenant or not tenant.is_active:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Specified tenant not found or inactive"
                )
            return target_tenant_id

        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Header 'X-Tenant-ID' is required for platform administrators to access tenant-scoped resources"
        )

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="User is not associated with any active tenant workspace"
    )


def get_current_tenant(
    tenant_id: UUID = Depends(get_current_tenant_id),
    db: Session = Depends(get_db)
) -> Tenant:
    """Returns the validated active Tenant model object for the current request context."""
    tenant = db.query(Tenant).filter(Tenant.id == tenant_id, Tenant.is_active.is_(True)).first()
    if not tenant:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tenant not found or inactive"
        )
    return tenant


def validate_tenant_access(
    target_tenant_id: UUID,
    current_user: User
) -> None:
    """
    Validates that current_user has permission to access target_tenant_id.
    - Platform admin can access any tenant.
    - Tenant users can only access their own tenant.
    """
    if current_user.is_platform_admin:
        return

    if current_user.tenant_id != target_tenant_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cross-tenant access denied: You cannot access data belonging to another tenant"
        )


TENANT_ADMIN_ROLE_NAMES = ("admin", "tenant_admin", "tenant admin")


def has_permission(user: User, required_permission: str) -> bool:
    """
    Evaluates whether user holds the requested permission:
    1. Platform administrators bypass all permission checks.
    2. Inactive role or missing role returns False.
    3. Tenant administrators (role 'admin', 'tenant_admin', or 'tenant admin') bypass permission checks within their tenant.
    4. Global admin permissions: {'admin': True} or {'*': True} pass all checks.
    5. Exact match: permissions.get(required_permission) is True.
    6. Domain wildcard match: e.g. 'issues:*' matches 'issues:create' or 'issues:read'.
    """
    if user.is_platform_admin:
        return True

    if not user.role or not user.role.is_active:
        return False

    # Tenant administrators have complete administrative control over their tenant
    role_name = (user.role.role_name or "").strip().lower()
    if role_name in TENANT_ADMIN_ROLE_NAMES:
        return True

    perms = user.role.permissions or {}

    if perms.get("admin") is True or perms.get("*") is True:
        return True

    if perms.get(required_permission) is True:
        return True

    if ":" in required_permission:
        domain = required_permission.split(":", 1)[0]
        if perms.get(f"{domain}:*") is True:
            return True

    return False


_PERMISSION_LABEL_CACHE: Optional[dict[str, str]] = None


def _get_permission_label(key: str) -> str:
    """Return the human-readable permission label from SYSTEM_PERMISSION_GROUPS."""
    global _PERMISSION_LABEL_CACHE
    if _PERMISSION_LABEL_CACHE is None:
        from services.role_service import SYSTEM_PERMISSION_GROUPS
        _PERMISSION_LABEL_CACHE = {
            perm.key: perm.label
            for group in SYSTEM_PERMISSION_GROUPS
            for perm in group.permissions
        }
    return _PERMISSION_LABEL_CACHE.get(key) or key.replace(":", " ").replace("_", " ").title()


def _format_permission_denied(perms: List[str]) -> str:
    """Format a user-friendly 403 error message instead of exposing raw permission keys."""
    filtered = [p for p in perms if p != "admin"] if any(p != "admin" for p in perms) else list(perms)
    labels: List[str] = []
    for key in filtered:
        label = _get_permission_label(key)
        if label not in labels:
            labels.append(label)

    if len(labels) == 1:
        return f"Permission denied: You need '{labels[0]}' permission to perform this action."
    if len(labels) == 2:
        return f"Permission denied: You need '{labels[0]}' or '{labels[1]}' permission to perform this action."
    if len(labels) == 3:
        return f"Permission denied: You need '{labels[0]}', '{labels[1]}', or '{labels[2]}' permission to perform this action."
    return "Permission denied: You do not have permission to perform this action."


def require_active_role(current_user: User = Depends(get_current_user)) -> User:
    """Reject requests from users whose assigned role is missing or has been deactivated."""
    if not current_user.is_platform_admin and (current_user.role is None or not current_user.role.is_active):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Permission denied: Your assigned role is missing or inactive.",
        )
    return current_user


def require_permission(permission: str):
    """
    FastAPI dependency factory enforcing a specific permission.
    Example:
        @router.post("/issues", dependencies=[Depends(require_permission("issues:create"))])
    """
    def _permission_guard(current_user: User = Depends(get_current_user)) -> User:
        if not has_permission(current_user, permission):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=_format_permission_denied([permission]),
            )
        return current_user
    return _permission_guard


def require_any_permission(*permissions: str):
    """
    FastAPI dependency factory requiring at least one of the specified permissions.
    Flattens any list/tuple/set items passed inside *permissions so callers using
    either variadic args or a single list both work safely.
    """
    flat_perms: List[str] = []
    for p in permissions:
        if isinstance(p, (list, tuple, set)):
            flat_perms.extend(str(item) for item in p)
        else:
            flat_perms.append(str(p))

    def _any_permission_guard(current_user: User = Depends(get_current_user)) -> User:
        if any(has_permission(current_user, p) for p in flat_perms):
            return current_user
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=_format_permission_denied(flat_perms),
        )
    return _any_permission_guard


def require_tenant_admin(
    current_user: User = Depends(get_current_user)
) -> User:
    """
    Restricts access to Tenant Administrators or Platform Administrators.
    """
    if current_user.is_platform_admin:
        return current_user

    if current_user.role and current_user.role.is_active:
        role_name = (current_user.role.role_name or "").strip().lower()
        perms = current_user.role.permissions or {}
        if role_name in TENANT_ADMIN_ROLE_NAMES or perms.get("admin") is True or perms.get("*") is True:
            return current_user

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Only Tenant Admin or Platform Admin can perform this action"
    )


def require_module(module_name: str):
    """
    Enforces that the current tenant's subscription plan (configured by Superadmin)
    entitles the tenant to use the specified module.
    Platform administrators bypass plan module checks.
    """
    def _module_guard(
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db)
    ) -> User:
        if current_user.is_platform_admin:
            return current_user

        tenant = current_user.tenant
        if not tenant and current_user.tenant_id:
            tenant = db.query(Tenant).filter(Tenant.id == current_user.tenant_id).first()

        if not tenant:
            return current_user

        if tenant.plan and tenant.plan.modules is not None:
            allowed_modules = tenant.plan.modules
            if isinstance(allowed_modules, list) and module_name not in allowed_modules:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail=f"The '{module_name}' module is not included in your organization's subscription plan ({tenant.plan.name}). Please contact your Super Administrator to upgrade your plan."
                )

        return current_user

    return _module_guard

