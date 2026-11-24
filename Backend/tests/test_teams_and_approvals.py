import uuid
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.main import app
from core.database import SessionLocal
from core.dependencies import get_current_user, get_current_tenant_id, require_tenant_admin
from models.user import User
from models.role import Role
from models.tenant import Tenant
from models.team import Team, TeamMember
from models.approval_config import ApprovalConfig


def _make_client(user: User, tenant_id: uuid.UUID) -> TestClient:
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[require_tenant_admin] = lambda: user
    app.dependency_overrides[get_current_tenant_id] = lambda: tenant_id
    return TestClient(app, raise_server_exceptions=True)


def test_teams_users_and_approvals_lifecycle():
    db: Session = SessionLocal()
    tenant_id = uuid.uuid4()
    tenant = Tenant(
        id=tenant_id,
        tenant_name=f"Team Tenant {tenant_id.hex[:6]}",
        slug=f"team-{tenant_id.hex[:6]}",
        is_active=True,
    )
    db.add(tenant)

    admin_role = Role(
        id=uuid.uuid4(),
        role_name="Admin",
        tenant_id=tenant_id,
        permissions={"admin": True},
        is_active=True,
    )
    db.add(admin_role)

    dev_role = Role(
        id=uuid.uuid4(),
        role_name="Developer",
        tenant_id=tenant_id,
        permissions={"issues:read": True},
        is_active=True,
    )
    db.add(dev_role)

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
        last_name="One",
        password_hash="testpass",
        tenant_id=tenant_id,
        role_id=dev_role.id,
        is_active=True,
    )
    db.add(member_user)

    db.commit()

    client = _make_client(admin_user, tenant_id)

    try:
        # 1. Create a Team
        team_payload = {
            "name": "Core Platform Squad",
            "description": "Squad managing core architecture",
            "member_ids": [str(member_user.id)],
            "lead_id": str(member_user.id),
        }
        res = client.post("/api/v1/teams", json=team_payload)
        assert res.status_code == 201, res.text
        created_team = res.json()
        assert created_team["name"] == "Core Platform Squad"
        assert created_team["members_count"] == 1
        team_id = created_team["id"]

        # 2. List Teams
        res = client.get("/api/v1/teams")
        assert res.status_code == 200
        teams = res.json()
        assert any(t["id"] == team_id for t in teams)

        # 3. Get Team Detail
        res = client.get(f"/api/v1/teams/{team_id}")
        assert res.status_code == 200
        team_detail = res.json()
        assert len(team_detail.get("members", [])) == 1
        assert team_detail["members"][0]["user_id"] == str(member_user.id)
        assert team_detail["members"][0]["is_lead"] is True

        # 4. Update Team
        res = client.put(f"/api/v1/teams/{team_id}", json={
            "name": "Platform & Infra Squad",
            "description": "Updated squad description",
        })
        assert res.status_code == 200
        assert res.json()["name"] == "Platform & Infra Squad"

        # 5. Remove & Add Member
        res = client.delete(f"/api/v1/teams/{team_id}/members/{member_user.id}")
        assert res.status_code == 204

        res = client.post(f"/api/v1/teams/{team_id}/members", json={
            "user_id": str(member_user.id),
            "is_lead": False,
        })
        assert res.status_code == 200

        # Clean member before deleting team
        client.delete(f"/api/v1/teams/{team_id}/members/{member_user.id}")
        res = client.delete(f"/api/v1/teams/{team_id}")
        assert res.status_code == 204

        # 6. Approval Config - Create
        appr_payload = {
            "entity_type": "ISSUE",
            "event_name": "close",
            "approver_role_ids": [str(admin_role.id)],
            "require_all": True,
            "min_approvals": 1,
        }
        res = client.post("/api/v1/approval-configs", json=appr_payload)
        assert res.status_code == 201, res.text
        appr_data = res.json()
        appr_id = appr_data["id"]
        assert appr_data["entity_type"] == "ISSUE"
        assert appr_data["event_name"] == "close"

        # 7. Approval Config - List
        res = client.get("/api/v1/approval-configs?entity_type=ISSUE")
        assert res.status_code == 200
        configs = res.json()
        assert any(c["id"] == appr_id for c in configs)

        # 8. Approval Config - Update
        res = client.put(f"/api/v1/approval-configs/{appr_id}", json={"is_active": False})
        assert res.status_code == 200
        assert res.json()["is_active"] is False

        # 9. Approval Config - Delete
        res = client.delete(f"/api/v1/approval-configs/{appr_id}")
        assert res.status_code == 204

        # 10. User Management - Update User & Reset Password
        res = client.put(f"/api/v1/users/{member_user.id}", json={
            "first_name": "UpdatedMember",
            "last_name": "LastName",
            "phone_number": "+1234567890",
            "role_id": str(admin_role.id),
        })
        assert res.status_code == 200, res.text
        updated_u = res.json()
        assert updated_u["first_name"] == "UpdatedMember"
        assert updated_u["role"] == "Admin"

        res = client.post(f"/api/v1/users/{member_user.id}/reset-password", json={
            "new_password": "NewSecretPassword123",
        })
        assert res.status_code == 200
        assert "Password reset successfully" in res.json()["message"]

        # 11. Multi-step Approval Config (Step 1: Developer -> Step 2: Admin) & TIMESHEET support
        multi_resp = client.post(
            "/api/v1/approval-configs",
            json={
                "entity_type": "BUG",
                "event_name": "close",
                "approval_steps": [
                    {"step_order": 1, "rule_type": "ANY", "approver_role_ids": [str(dev_role.id)]},
                    {"step_order": 2, "rule_type": "ALL", "approver_role_ids": [str(admin_role.id)]},
                ],
            },
        )
        assert multi_resp.status_code == 201, multi_resp.text
        multi_cfg = multi_resp.json()
        assert len(multi_cfg["approval_steps"]) == 2
        assert multi_cfg["approval_steps"][0]["approver_roles"][0]["role_name"] == "Developer"
        assert multi_cfg["approval_steps"][1]["approver_roles"][0]["role_name"] == "Admin"

        ts_resp = client.post(
            "/api/v1/approval-configs",
            json={
                "entity_type": "TIMESHEET",
                "event_name": "submit",
                "approver_role_ids": [str(admin_role.id)],
                "require_all": False,
            },
        )
        assert ts_resp.status_code == 201, ts_resp.text
        assert ts_resp.json()["entity_type"] == "TIMESHEET"

        # Cross-tenant role ID rejected
        bad_role_resp = client.post(
            "/api/v1/approval-configs",
            json={
                "entity_type": "ISSUE",
                "event_name": "close",
                "approver_role_ids": [str(uuid.uuid4())],
            },
        )
        assert bad_role_resp.status_code == 400

        # Duplicate rename on PUT rejected (409)
        ts2_resp = client.post(
            "/api/v1/approval-configs",
            json={
                "entity_type": "TIMESHEET",
                "event_name": "approve",
                "approver_role_ids": [str(dev_role.id)],
            },
        )
        assert ts2_resp.status_code == 201
        dup_upd = client.put(
            f"/api/v1/approval-configs/{ts2_resp.json()['id']}",
            json={"event_name": "submit"},
        )
        assert dup_upd.status_code == 409

    finally:
        app.dependency_overrides.clear()
        # Clean up database
        db.query(TeamMember).filter(TeamMember.team_id == team_id).delete()
        db.query(Team).filter(Team.tenant_id == tenant_id).delete()
        db.query(ApprovalConfig).filter(ApprovalConfig.tenant_id == tenant_id).delete()
        db.query(User).filter(User.tenant_id == tenant_id).delete()
        db.query(Role).filter(Role.tenant_id == tenant_id).delete()
        db.query(Tenant).filter(Tenant.id == tenant_id).delete()
        db.commit()
        db.close()
