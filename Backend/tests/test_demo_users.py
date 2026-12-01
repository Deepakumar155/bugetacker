from datetime import datetime, timedelta, timezone
import uuid
import pytest
from fastapi.testclient import TestClient

from app.main import app
from core.config import settings
from core.database import SessionLocal
from core.security import hash_password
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

    res = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@inaivia.com", "password": "admin@123"},
    )
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def test_demo_user_lifecycle_and_expiry(client, db, platform_admin_token):
    headers = {"Authorization": f"Bearer {platform_admin_token}"}
    unique_slug = f"demo-corp-{uuid.uuid4().hex[:6]}"

    # 1. Create a tenant to host the demo user
    tenant_res = client.post(
        "/api/v1/tenants",
        json={
            "name": "Demo Corp",
            "slug": unique_slug,
            "max_employees": 10,
            "max_admins": 2,
            "admin_first_name": "Tenant",
            "admin_last_name": "Owner",
            "admin_email": f"owner@{unique_slug}.com",
            "temporary_password": "TenantOwner@123",
            "require_password_reset": False,
        },
        headers=headers,
    )
    assert tenant_res.status_code == 201, tenant_res.text
    tenant_id = tenant_res.json()["tenant"]["id"]

    # 2. Fetch available roles for the tenant
    roles_res = client.get(
        f"/api/v1/superadmin/demo-users/tenants/{tenant_id}/roles",
        headers=headers,
    )
    assert roles_res.status_code == 200, roles_res.text
    roles = roles_res.json()
    assert len(roles) >= 1
    role_id = roles[0]["id"]

    # 3. Create a demo user with 2-hour expiry
    demo_email = f"prospect@{unique_slug}.com"
    create_res = client.post(
        "/api/v1/superadmin/demo-users",
        json={
            "first_name": "Demo",
            "last_name": "Prospect",
            "email": demo_email,
            "password": "DemoUser@123",
            "tenant_id": tenant_id,
            "role_id": role_id,
            "duration_value": 2,
            "duration_unit": "hours",
            "notes": "Prospect walkthrough",
        },
        headers=headers,
    )
    assert create_res.status_code == 201, create_res.text
    demo_item = create_res.json()
    demo_id = demo_item["id"]
    assert demo_item["status"] == "active"
    assert demo_item["is_demo"] is True
    assert demo_item["demo_expires_at"] is not None

    # 4. Demo user can log in and call /auth/me
    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": demo_email, "password": "DemoUser@123"},
    )
    assert login_res.status_code == 200, login_res.text
    demo_token = login_res.json()["access_token"]

    me_res = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {demo_token}"},
    )
    assert me_res.status_code == 200, me_res.text
    assert me_res.json()["is_demo"] is True

    # 5. Simulate expiry in the past; active token and login must be rejected
    user_row = db.query(User).filter(User.id == uuid.UUID(demo_id)).first()
    user_row.demo_expires_at = datetime.now(timezone.utc) - timedelta(minutes=5)
    db.commit()

    expired_me = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {demo_token}"},
    )
    assert expired_me.status_code == 401

    expired_login = client.post(
        "/api/v1/auth/login",
        json={"email": demo_email, "password": "DemoUser@123"},
    )
    assert expired_login.status_code == 403

    # 6. Extend expiry from platform admin and verify login works again
    extend_res = client.post(
        f"/api/v1/superadmin/demo-users/{demo_id}/extend",
        json={
            "duration_value": 3,
            "duration_unit": "days",
            "from_now": True,
            "reactivate": True,
        },
        headers=headers,
    )
    assert extend_res.status_code == 200, extend_res.text
    assert extend_res.json()["status"] == "active"

    relogin_res = client.post(
        "/api/v1/auth/login",
        json={"email": demo_email, "password": "DemoUser@123"},
    )
    assert relogin_res.status_code == 200, relogin_res.text

    # 7. Expire immediately and verify access is blocked with expired status
    expire_now_res = client.post(
        f"/api/v1/superadmin/demo-users/{demo_id}/expire-now",
        headers=headers,
    )
    assert expire_now_res.status_code == 200, expire_now_res.text
    assert expire_now_res.json()["status"] == "expired"

    # 8. Delete unused demo user cleanly
    del_res = client.delete(
        f"/api/v1/superadmin/demo-users/{demo_id}",
        headers=headers,
    )
    assert del_res.status_code == 200, del_res.text
