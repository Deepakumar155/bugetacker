import uuid
import pytest
from fastapi.testclient import TestClient

from app.main import app
from core.config import settings
from core.database import SessionLocal
from core.security import hash_password
from models.audit_log import AuditLog
from models.plan import Plan
from models.role import Role
from models.tenant import Tenant
from models.user import User


@pytest.fixture
def db():
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client():
    settings.RATE_LIMIT_ENABLED = False
    with TestClient(app) as c:
        yield c


def _login(client: TestClient, email: str, password: str) -> str:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


@pytest.fixture
def platform_admin_token(client, db):
    role = db.query(Role).filter(Role.role_name == "platform_admin").first()
    if not role:
        role = Role(
            id=uuid.uuid4(),
            role_name="platform_admin",
            description="Global Platform Admin",
            permissions={"all": True},
            tenant_id=None,
            is_active=True,
        )
        db.add(role)
        db.commit()

    admin = db.query(User).filter(User.email == "admin@inaivia.com").first()
    if not admin:
        admin = User(
            id=uuid.uuid4(),
            first_name="Platform",
            last_name="Admin",
            email="admin@inaivia.com",
            password_hash=hash_password("admin@123"),
            tenant_id=None,
            role_id=role.id,
            is_platform_admin=True,
            is_active=True,
            is_email_verified=True,
            must_change_password=False,
        )
        db.add(admin)
        db.commit()

    return _login(client, "admin@inaivia.com", "admin@123")


def _create_tenant_with_admin(client: TestClient, platform_token: str, suffix: str):
    slug = f"audit-{suffix}"
    admin_email = f"admin-{suffix}@example.com"
    admin_pwd = "Admin@12345"
    res = client.post(
        "/api/v1/tenants",
        headers={"Authorization": f"Bearer {platform_token}"},
        json={
            "tenant_name": f"Audit Corp {suffix}",
            "slug": slug,
            "admin_first_name": "Tenant",
            "admin_last_name": "Admin",
            "admin_email": admin_email,
            "temporary_password": admin_pwd,
            "require_password_reset": False,
        },
    )
    assert res.status_code == 201, res.text
    tenant_id = res.json()["tenant"]["id"]
    token = _login(client, admin_email, admin_pwd)
    return tenant_id, admin_email, token


def test_platform_and_tenant_audit_logs_and_isolation(client, db, platform_admin_token):
    suffix_a = uuid.uuid4().hex[:8]
    suffix_b = uuid.uuid4().hex[:8]

    tenant_a_id, admin_a_email, token_a = _create_tenant_with_admin(client, platform_admin_token, suffix_a)
    tenant_b_id, admin_b_email, token_b = _create_tenant_with_admin(client, platform_admin_token, suffix_b)

    # 1. Platform admin resets tenant A admin password (must log critical event & never leak password)
    secret_temp_pwd = "SuperSecret#9988"
    reset_res = client.post(
        f"/api/v1/superadmin/tenants/{tenant_a_id}/reset-admin-password",
        headers={"Authorization": f"Bearer {platform_admin_token}"},
        json={"temporary_password": secret_temp_pwd, "require_password_reset": False},
    )
    assert reset_res.status_code == 200, reset_res.text

    # 2. Failed login attempt for Tenant A admin
    bad_login = client.post(
        "/api/v1/auth/login",
        json={"email": admin_a_email, "password": "WrongPassword!1"},
    )
    assert bad_login.status_code == 401

    # Re-login Tenant A admin with new password
    token_a = _login(client, admin_a_email, secret_temp_pwd)

    # 3. Tenant A admin creates a custom role and a member without audit_log:read
    role_res = client.post(
        "/api/v1/roles",
        headers={"Authorization": f"Bearer {token_a}"},
        json={
            "role_name": f"Viewer-{suffix_a}",
            "description": "Read-only issues",
            "permissions": {"issue:read": True},
        },
    )
    assert role_res.status_code == 201, role_res.text
    role_id = role_res.json()["id"]

    member_email = f"member-{suffix_a}@example.com"
    user_res = client.post(
        "/api/v1/users",
        headers={"Authorization": f"Bearer {token_a}"},
        json={
            "email": member_email,
            "first_name": "Regular",
            "last_name": "Member",
            "role": f"Viewer-{suffix_a}",
            "temporary_password": "Member@12345",
            "require_password_reset": False,
        },
    )
    assert user_res.status_code == 201, user_res.text
    member_token = _login(client, member_email, "Member@12345")

    # 4. Non-admin member without audit_log:read gets 403 on tenant audit logs
    denied = client.get(
        "/api/v1/tenant/audit-logs",
        headers={"Authorization": f"Bearer {member_token}"},
    )
    assert denied.status_code == 403

    # 5. Tenant A admin sees Tenant A's tenant-scoped logs only (no platform logs, no Tenant B logs)
    tenant_a_logs_res = client.get(
        "/api/v1/tenant/audit-logs",
        headers={"Authorization": f"Bearer {token_a}"},
        params={"limit": 100},
    )
    assert tenant_a_logs_res.status_code == 200, tenant_a_logs_res.text
    items_a = tenant_a_logs_res.json()["items"]
    actions_a = {item["action"] for item in items_a}
    assert "role.created" in actions_a
    assert "user.created" in actions_a
    assert "auth.login_failed" in actions_a
    assert "tenant.admin_password_reset" not in actions_a
    assert all(item["scope"] == "tenant" and item["tenant_id"] == tenant_a_id for item in items_a)

    # 6. Tenant B admin sees ZERO of Tenant A's logs
    tenant_b_logs_res = client.get(
        "/api/v1/tenant/audit-logs",
        headers={"Authorization": f"Bearer {token_b}"},
        params={"limit": 100},
    )
    assert tenant_b_logs_res.status_code == 200
    items_b = tenant_b_logs_res.json()["items"]
    assert all(item["tenant_id"] == tenant_b_id for item in items_b)
    assert not any(item["entity_name"] == member_email for item in items_b)

    # 7. Platform admin sees platform events, password is never leaked, and stats/CSV export work
    sa_logs_res = client.get(
        "/api/v1/superadmin/audit-logs",
        headers={"Authorization": f"Bearer {platform_admin_token}"},
        params={"scope": "platform", "tenant_id": tenant_a_id, "limit": 50},
    )
    assert sa_logs_res.status_code == 200, sa_logs_res.text
    sa_items = sa_logs_res.json()["items"]
    sa_actions = {item["action"] for item in sa_items}
    assert "tenant.created" in sa_actions
    assert "tenant.admin_password_reset" in sa_actions
    assert secret_temp_pwd not in sa_logs_res.text

    sa_stats = client.get(
        "/api/v1/superadmin/audit-logs/stats",
        headers={"Authorization": f"Bearer {platform_admin_token}"},
    )
    assert sa_stats.status_code == 200
    assert sa_stats.json()["total_events"] >= 1

    sa_csv = client.get(
        "/api/v1/superadmin/audit-logs/export",
        headers={"Authorization": f"Bearer {platform_admin_token}"},
        params={"tenant_id": tenant_a_id},
    )
    assert sa_csv.status_code == 200
    assert "text/csv" in sa_csv.headers["content-type"]

    tenant_csv = client.get(
        "/api/v1/tenant/audit-logs/export",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert tenant_csv.status_code == 200
    assert "text/csv" in tenant_csv.headers["content-type"]

    # Clean up test logs created for these tenants
    db.query(AuditLog).filter(AuditLog.tenant_id.in_([uuid.UUID(tenant_a_id), uuid.UUID(tenant_b_id)])).delete(
        synchronize_session=False
    )
    db.commit()
