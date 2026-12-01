"""
Tests enforcing that each user can belong to only one team at a time.
"""
import uuid
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.main import app
from core.database import SessionLocal
from core.dependencies import get_current_user, get_current_tenant_id
from models.role import Role
from models.team import Team, TeamMember
from models.tenant import Tenant
from models.user import User


@pytest.fixture(scope="module")
def db_session():
    db = SessionLocal()
    yield db
    db.close()


@pytest.fixture(scope="module")
def team_ctx(db_session: Session):
    tenant = Tenant(
        id=uuid.uuid4(),
        tenant_name="Single Team Tenant",
        slug=f"single-team-{uuid.uuid4().hex[:8]}",
        is_active=True,
    )
    db_session.add(tenant)
    db_session.commit()

    role = Role(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        role_name="Team Admin",
        permissions={"admin": True},
        is_active=True,
    )
    db_session.add(role)
    db_session.commit()

    admin_user = User(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        email=f"tadmin-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy",
        first_name="Team",
        last_name="Admin",
        role_id=role.id,
        is_active=True,
        is_platform_admin=False,
    )
    member_a = User(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        email=f"membera-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy",
        first_name="Alice",
        last_name="Dev",
        role_id=role.id,
        is_active=True,
        is_platform_admin=False,
    )
    db_session.add_all([admin_user, member_a])
    db_session.commit()

    yield {"tenant": tenant, "admin_user": admin_user, "member_a": member_a}

    db_session.rollback()
    db_session.query(Team).filter(Team.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.query(User).filter(User.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.query(Role).filter(Role.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.delete(tenant)
    db_session.commit()


def test_user_can_belong_to_only_one_team(team_ctx):
    app.dependency_overrides[get_current_user] = lambda: team_ctx["admin_user"]
    app.dependency_overrides[get_current_tenant_id] = lambda: team_ctx["tenant"].id
    member_a_id = str(team_ctx["member_a"].id)

    try:
        client = TestClient(app)

        # 1. Create Team 1 with Member A -> 201
        r1 = client.post(
            "/api/v1/teams",
            json={"name": "Alpha Team", "member_ids": [member_a_id], "lead_id": member_a_id},
        )
        assert r1.status_code == 201, r1.text
        team1_id = r1.json()["id"]

        # 2. Creating Team 2 with Member A -> 409
        r2 = client.post(
            "/api/v1/teams",
            json={"name": "Beta Team", "member_ids": [member_a_id]},
        )
        assert r2.status_code == 409, r2.text
        assert "Alpha Team" in r2.json()["detail"]

        # 3. Create Team 2 empty -> 201
        r2_empty = client.post("/api/v1/teams", json={"name": "Beta Team", "member_ids": []})
        assert r2_empty.status_code == 201, r2_empty.text
        team2_id = r2_empty.json()["id"]

        # 4. Updating Team 2 to include Member A -> 409
        r_upd = client.put(f"/api/v1/teams/{team2_id}", json={"member_ids": [member_a_id]})
        assert r_upd.status_code == 409, r_upd.text

        # 5. Adding Member A directly to Team 2 -> 409
        r_add = client.post(f"/api/v1/teams/{team2_id}/members", json={"user_id": member_a_id, "is_lead": False})
        assert r_add.status_code == 409, r_add.text

        # 6. Remove Member A from Team 1 -> 204, then add to Team 2 -> 201
        r_rem = client.delete(f"/api/v1/teams/{team1_id}/members/{member_a_id}")
        assert r_rem.status_code == 204, r_rem.text

        r_add_ok = client.post(f"/api/v1/teams/{team2_id}/members", json={"user_id": member_a_id, "is_lead": False})
        assert r_add_ok.status_code == 200, r_add_ok.text
    finally:
        app.dependency_overrides.clear()
