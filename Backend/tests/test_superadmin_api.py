import uuid
import pytest
from fastapi.testclient import TestClient

from app.main import app
from core.database import SessionLocal
from core.security import hash_password
from models.user import User
from models.role import Role
from models.plan import Plan
from models.tenant import Tenant
from core.config import settings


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
    # Ensure platform admin role exists
    role = db.query(Role).filter(Role.role_name == "platform_admin").first()
    if not role:
        role = Role(
            id=uuid.uuid4(),
            role_name="platform_admin",
            description="Global Platform Admin",
            permissions={"all": True},
            tenant_id=None,
            is_active=True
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
            must_change_password=False
        )
        db.add(admin)
        db.commit()

    res = client.post("/api/v1/auth/login", json={
        "email": "admin@inaivia.com",
        "password": "admin@123"
    })
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def test_plans_lifecycle(client, platform_admin_token):
    headers = {"Authorization": f"Bearer {platform_admin_token}"}

    # 1. List plans
    res = client.get("/api/v1/plans", headers=headers)
    assert res.status_code == 200
    plans = res.json()
    assert isinstance(plans, list)
    assert len(plans) >= 1

    # 2. Create custom plan
    unique_code = f"custom-tier-{uuid.uuid4().hex[:6]}"
    plan_payload = {
        "name": "Custom Tier",
        "code": unique_code,
        "description": "Custom Enterprise Tier",
        "price_per_employee": 150.0,
        "base_price_monthly": 1500.0,
        "base_price_yearly": 15000.0,
        "max_employees": 300,
        "max_admins": 4,
        "trial_days": 10,
        "display_order": 9,
        "is_popular": False,
        "is_custom": True,
        "modules": ["people", "issues", "test_management"]
    }
    create_res = client.post("/api/v1/plans", json=plan_payload, headers=headers)
    assert create_res.status_code == 201, create_res.text
    created_plan = create_res.json()
    plan_id = created_plan["id"]
    assert created_plan["code"] == unique_code

    # 3. Toggle plan status
    status_res = client.patch(f"/api/v1/plans/{plan_id}/status", json={"is_active": False}, headers=headers)
    assert status_res.status_code == 200
    assert status_res.json()["is_active"] is False


def test_tenants_superadmin_flow(client, platform_admin_token):
    headers = {"Authorization": f"Bearer {platform_admin_token}"}

    # 1. List tenants
    list_res = client.get("/api/v1/tenants", headers=headers)
    assert list_res.status_code == 200
    assert "items" in list_res.json()
    assert "total" in list_res.json()

    # 2. Get stats
    stats_res = client.get("/api/v1/tenants/stats", headers=headers)
    assert stats_res.status_code == 200
    stats = stats_res.json()
    assert "total_tenants" in stats
    assert "active_tenants" in stats
    assert "total_users" in stats
    assert "tenants_by_plan" in stats

    # 3. Create tenant using flat frontend structure
    unique_slug = f"qa-corp-{uuid.uuid4().hex[:6]}"
    create_payload = {
        "name": "QA Corp Int",
        "slug": unique_slug,
        "domain": "qacorp.com",
        "industry": "Quality Assurance",
        "max_employees": 50,
        "max_admins": 2,
        "admin_first_name": "QA",
        "admin_last_name": "Admin",
        "admin_email": f"admin@{unique_slug}.com",
        "admin_phone": "9998887776",
        "temporary_password": "TenantAdmin@123",
        "require_password_reset": True
    }
    create_res = client.post("/api/v1/tenants", json=create_payload, headers=headers)
    assert create_res.status_code == 201, create_res.text
    tenant_data = create_res.json()["tenant"]
    tenant_id = tenant_data["id"]

    # 4. Detail via superadmin route
    detail_res = client.get(f"/api/v1/superadmin/tenants/{tenant_id}", headers=headers)
    assert detail_res.status_code == 200
    assert detail_res.json()["name"] == "QA Corp Int"

    # 5. Update tenant details
    update_res = client.patch(
        f"/api/v1/superadmin/tenants/{tenant_id}",
        json={"name": "QA Corp Global", "industry": "Technology"},
        headers=headers
    )
    assert update_res.status_code == 200
    assert update_res.json()["name"] == "QA Corp Global"
    assert update_res.json()["industry"] == "Technology"

    # 6. Reset admin password
    reset_res = client.post(
        f"/api/v1/superadmin/tenants/{tenant_id}/reset-admin-password",
        json={"temporary_password": "ResetPassword@999", "require_password_reset": True},
        headers=headers
    )
    assert reset_res.status_code == 200
    assert "successfully" in reset_res.json()["message"]

    # 7. Toggle tenant status
    status_toggle = client.patch(
        f"/api/v1/tenants/{tenant_id}/status",
        json={"is_active": False},
        headers=headers
    )
    assert status_toggle.status_code == 200
    assert status_toggle.json()["is_active"] is False
