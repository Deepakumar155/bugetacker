import uuid
import pytest
from unittest.mock import MagicMock
from fastapi import HTTPException

from models.user import User
from models.role import Role
from models.tenant import Tenant
from core.dependencies import (
    has_permission,
    require_permission,
    require_any_permission,
    require_tenant_admin,
    validate_tenant_access,
    get_current_tenant_id,
)


def create_mock_user(
    is_platform_admin: bool = False,
    tenant_id: uuid.UUID = None,
    role_name: str = "member",
    permissions: dict = None,
    is_active: bool = True,
    role_active: bool = True,
    tenant_active: bool = True,
) -> User:
    user = User()
    user.id = uuid.uuid4()
    user.is_platform_admin = is_platform_admin
    user.tenant_id = tenant_id
    user.is_active = is_active

    if role_name:
        role = Role()
        role.id = uuid.uuid4()
        role.role_name = role_name
        role.permissions = permissions or {}
        role.is_active = role_active
        user.role = role
    else:
        user.role = None

    if tenant_id:
        tenant = Tenant()
        tenant.id = tenant_id
        tenant.tenant_name = "Test Tenant"
        tenant.slug = "test-tenant"
        tenant.is_active = tenant_active
        user.tenant = tenant
    else:
        user.tenant = None

    return user


# ==========================================
# 1. RBAC Permissions Tests (has_permission)
# ==========================================

def test_platform_admin_bypasses_all_permissions():
    user = create_mock_user(is_platform_admin=True)
    assert has_permission(user, "issues:create") is True
    assert has_permission(user, "any:arbitrary:permission") is True


def test_inactive_role_denies_permission():
    user = create_mock_user(
        permissions={"issues:create": True},
        role_active=False
    )
    assert has_permission(user, "issues:create") is False


def test_admin_and_wildcard_roles_grant_all_permissions():
    admin_user = create_mock_user(permissions={"admin": True})
    assert has_permission(admin_user, "issues:delete") is True

    star_user = create_mock_user(permissions={"*": True})
    assert has_permission(star_user, "test_cases:execute") is True


def test_exact_permission_matching():
    user = create_mock_user(permissions={"issues:read": True, "issues:create": True})
    assert has_permission(user, "issues:read") is True
    assert has_permission(user, "issues:create") is True
    assert has_permission(user, "issues:delete") is False


def test_domain_wildcard_matching():
    user = create_mock_user(permissions={"issues:*": True})
    assert has_permission(user, "issues:read") is True
    assert has_permission(user, "issues:update") is True
    assert has_permission(user, "issues:delete") is True
    # Other domains should fail
    assert has_permission(user, "test_cases:read") is False


# ====================================================
# 2. Dependency Factories (require_permission)
# ====================================================

def test_require_permission_guard_allowed():
    user = create_mock_user(permissions={"test_runs:execute": True})
    guard = require_permission("test_runs:execute")
    result = guard(current_user=user)
    assert result == user


def test_require_permission_guard_forbidden():
    user = create_mock_user(permissions={"test_runs:read": True})
    guard = require_permission("test_runs:delete")
    with pytest.raises(HTTPException) as exc_info:
        guard(current_user=user)
    assert exc_info.value.status_code == 403
    assert "Permission denied" in exc_info.value.detail and "Delete Test Runs" in exc_info.value.detail


def test_require_any_permission_guard():
    user = create_mock_user(permissions={"issues:read": True})
    guard = require_any_permission("issues:read", "issues:write")
    assert guard(current_user=user) == user

    guard_denied = require_any_permission("admin", "issues:delete")
    with pytest.raises(HTTPException) as exc_info:
        guard_denied(current_user=user)
    assert exc_info.value.status_code == 403


# ====================================================
# 3. Tenant Context Validation (get_current_tenant_id)
# ====================================================

def test_tenant_user_returns_tenant_id():
    t_id = uuid.uuid4()
    user = create_mock_user(tenant_id=t_id, tenant_active=True)
    db = MagicMock()

    resolved_id = get_current_tenant_id(current_user=user, db=db, x_tenant_id=None)
    assert resolved_id == t_id


def test_tenant_user_with_matching_header_returns_tenant_id():
    t_id = uuid.uuid4()
    user = create_mock_user(tenant_id=t_id, tenant_active=True)
    db = MagicMock()

    resolved_id = get_current_tenant_id(current_user=user, db=db, x_tenant_id=str(t_id))
    assert resolved_id == t_id


def test_tenant_user_with_cross_tenant_header_raises_forbidden():
    t1 = uuid.uuid4()
    t2 = uuid.uuid4()
    user = create_mock_user(tenant_id=t1, tenant_active=True)
    db = MagicMock()

    with pytest.raises(HTTPException) as exc_info:
        get_current_tenant_id(current_user=user, db=db, x_tenant_id=str(t2))
    assert exc_info.value.status_code == 403
    assert "Cross-tenant access forbidden" in exc_info.value.detail


def test_inactive_tenant_raises_forbidden():
    t_id = uuid.uuid4()
    user = create_mock_user(tenant_id=t_id, tenant_active=False)
    db = MagicMock()

    with pytest.raises(HTTPException) as exc_info:
        get_current_tenant_id(current_user=user, db=db, x_tenant_id=None)
    assert exc_info.value.status_code == 403
    assert "Tenant workspace is inactive or disabled" in exc_info.value.detail


def test_platform_admin_without_header_raises_bad_request():
    admin = create_mock_user(is_platform_admin=True, tenant_id=None)
    db = MagicMock()

    with pytest.raises(HTTPException) as exc_info:
        get_current_tenant_id(current_user=admin, db=db, x_tenant_id=None)
    assert exc_info.value.status_code == 400
    assert "Header 'X-Tenant-ID' is required" in exc_info.value.detail


def test_platform_admin_with_valid_header_returns_target_tenant():
    admin = create_mock_user(is_platform_admin=True, tenant_id=None)
    target_tenant_id = uuid.uuid4()

    mock_tenant = Tenant()
    mock_tenant.id = target_tenant_id
    mock_tenant.is_active = True

    db = MagicMock()
    db.query().filter().first.return_value = mock_tenant

    resolved_id = get_current_tenant_id(current_user=admin, db=db, x_tenant_id=str(target_tenant_id))
    assert resolved_id == target_tenant_id


def test_platform_admin_with_inactive_or_missing_tenant_raises_not_found():
    admin = create_mock_user(is_platform_admin=True, tenant_id=None)
    target_tenant_id = uuid.uuid4()

    db = MagicMock()
    db.query().filter().first.return_value = None

    with pytest.raises(HTTPException) as exc_info:
        get_current_tenant_id(current_user=admin, db=db, x_tenant_id=str(target_tenant_id))
    assert exc_info.value.status_code == 404
    assert "Specified tenant not found or inactive" in exc_info.value.detail


# ====================================================
# 4. Cross-Tenant Access Boundary (validate_tenant_access)
# ====================================================

def test_validate_tenant_access_same_tenant_succeeds():
    t_id = uuid.uuid4()
    user = create_mock_user(tenant_id=t_id)
    # Should not raise
    validate_tenant_access(target_tenant_id=t_id, current_user=user)


def test_validate_tenant_access_foreign_tenant_raises_forbidden():
    t1 = uuid.uuid4()
    t2 = uuid.uuid4()
    user = create_mock_user(tenant_id=t1)

    with pytest.raises(HTTPException) as exc_info:
        validate_tenant_access(target_tenant_id=t2, current_user=user)
    assert exc_info.value.status_code == 403
    assert "Cross-tenant access denied" in exc_info.value.detail


def test_validate_tenant_access_platform_admin_bypasses():
    admin = create_mock_user(is_platform_admin=True, tenant_id=None)
    any_tenant = uuid.uuid4()
    # Should not raise
    validate_tenant_access(target_tenant_id=any_tenant, current_user=admin)


# ====================================================
# 5. Role Boundary Guard (require_tenant_admin)
# ====================================================

def test_require_tenant_admin_platform_admin_allowed():
    admin = create_mock_user(is_platform_admin=True)
    assert require_tenant_admin(current_user=admin) == admin


def test_require_tenant_admin_tenant_admin_role_allowed():
    user = create_mock_user(role_name="tenant_admin", tenant_id=uuid.uuid4())
    assert require_tenant_admin(current_user=user) == user


def test_require_tenant_admin_admin_permission_allowed():
    user = create_mock_user(role_name="lead", permissions={"admin": True}, tenant_id=uuid.uuid4())
    assert require_tenant_admin(current_user=user) == user


def test_require_tenant_admin_regular_member_forbidden():
    user = create_mock_user(role_name="tester", permissions={"test:read": True}, tenant_id=uuid.uuid4())
    with pytest.raises(HTTPException) as exc_info:
        require_tenant_admin(current_user=user)
    assert exc_info.value.status_code == 403
    assert "Only Tenant Admin or Platform Admin" in exc_info.value.detail
