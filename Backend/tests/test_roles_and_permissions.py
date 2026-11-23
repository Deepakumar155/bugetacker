import uuid
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from sqlalchemy import text

from app.main import app
from core.database import SessionLocal
from core.dependencies import get_current_user, get_current_tenant_id
from models.user import User
from models.role import Role
from models.tenant import Tenant


def _make_client(user: User, tenant_id: uuid.UUID) -> TestClient:
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[get_current_tenant_id] = lambda: tenant_id
    return TestClient(app, raise_server_exceptions=True)


def test_roles_and_permissions_lifecycle():
    db: Session = SessionLocal()
    tenant_id = uuid.uuid4()
    tenant = Tenant(
        id=tenant_id,
        tenant_name=f"Role Tenant {tenant_id.hex[:6]}",
        slug=f"role-{tenant_id.hex[:6]}",
        is_active=True,
    )
    db.add(tenant)

    admin_role = Role(
        id=uuid.uuid4(),
        role_name="Tenant Admin",
        tenant_id=tenant_id,
        permissions={"admin": True},
        is_active=True,
    )
    db.add(admin_role)

    admin_user = User(
        id=uuid.uuid4(),
        email=f"admin@{tenant.slug}.com",
        first_name="Admin",
        last_name="User",
        password_hash="testpass",
        tenant_id=tenant_id,
        role_id=admin_role.id,
        is_active=True,
    )
    db.add(admin_user)

    member_user = User(
        id=uuid.uuid4(),
        email=f"member@{tenant.slug}.com",
        first_name="Member",
        last_name="User",
        password_hash="testpass",
        tenant_id=tenant_id,
        role_id=admin_role.id,
        is_active=True,
    )
    db.add(member_user)
    db.commit()

    try:
        client = _make_client(admin_user, tenant_id)

        # 1. Get permissions catalog
        resp = client.get("/api/v1/roles/permissions")
        assert resp.status_code == 200
        groups = resp.json()
        assert len(groups) >= 5
        categories = [g["category"] for g in groups]
        assert "Projects & Planning" in categories
        assert "Issues & Bugs" in categories
        assert "Team & Access Administration" in categories

        # 2. List accessible roles for this tenant
        resp = client.get("/api/v1/roles")
        assert resp.status_code == 200
        roles = resp.json()
        assert any(r["role_name"] == "Tenant Admin" for r in roles)

        # 3. Create a custom role with fine-grained permissions
        create_payload = {
            "role_name": "QA Specialist",
            "description": "Can execute test runs and report defects",
            "permissions": {
                "issue:create": True,
                "issue:read": True,
                "test_runs:read": True,
                "test_runs:execute": True,
            },
            "is_active": True,
        }
        resp = client.post("/api/v1/roles", json=create_payload)
        assert resp.status_code == 201
        created_role = resp.json()
        role_id = created_role["id"]
        assert created_role["role_name"] == "QA Specialist"
        assert created_role["permissions"]["test_runs:execute"] is True
        assert created_role["is_system"] is False

        # 4. Duplicate role name in same tenant should return 409 Conflict
        resp = client.post("/api/v1/roles", json=create_payload)
        assert resp.status_code == 409

        # 5. Update custom role
        update_payload = {
            "description": "Updated QA role description",
            "permissions": {
                "issue:create": True,
                "issue:read": True,
                "test_runs:read": True,
                "test_runs:execute": True,
                "issue:comment": True,
            },
        }
        resp = client.put(f"/api/v1/roles/{role_id}", json=update_payload)
        assert resp.status_code == 200
        assert resp.json()["permissions"]["issue:comment"] is True
        assert resp.json()["description"] == "Updated QA role description"

        # 6. Reassign a team member to this custom role
        assign_payload = {"role_id": role_id}
        resp = client.put(f"/api/v1/roles/users/{member_user.id}/role", json=assign_payload)
        assert resp.status_code == 200
        assert resp.json()["role"] == "QA Specialist"

        # 7. Attempting to delete role while user is assigned must fail with 400
        resp = client.delete(f"/api/v1/roles/{role_id}")
        assert resp.status_code == 400
        assert "assigned" in resp.json()["detail"].lower()

        # 8. Reassign member back to Admin, then delete role successfully
        client.put(f"/api/v1/roles/users/{member_user.id}/role", json={"role_id": str(admin_role.id)})
        resp = client.delete(f"/api/v1/roles/{role_id}")
        assert resp.status_code == 204

        # 9. Verify role is deleted
        resp = client.get(f"/api/v1/roles/{role_id}")
        assert resp.status_code == 404

    finally:
        # Cleanup
        app.dependency_overrides.clear()
        db.rollback()
        db.query(User).filter(User.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(Role).filter(Role.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(Tenant).filter(Tenant.id == tenant_id).delete(synchronize_session=False)
        db.commit()
        db.close()
