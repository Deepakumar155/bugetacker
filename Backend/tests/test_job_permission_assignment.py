import uuid
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.main import app
from core.database import SessionLocal
from core.dependencies import get_current_tenant_id, get_current_user
from models.master_data import MasterDataOption
from models.project import Project, ProjectMember
from models.role import Role
from models.tenant import Tenant
from models.user import User


def _make_client(user: User, tenant_id: uuid.UUID) -> TestClient:
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[get_current_tenant_id] = lambda: tenant_id
    return TestClient(app)


def test_job_permission_assignment_guards():
    db: Session = SessionLocal()
    tid = uuid.uuid4()
    tenant = Tenant(
        id=tid,
        tenant_name=f"JobPerm {tid.hex[:6]}",
        slug=f"jobperm-{tid.hex[:6]}",
        is_active=True,
    )
    db.add(tenant)

    admin_role = Role(
        id=uuid.uuid4(),
        tenant_id=tid,
        role_name="Admin",
        permissions={"admin": True},
        is_active=True,
    )
    dev_no_test_role = Role(
        id=uuid.uuid4(),
        tenant_id=tid,
        role_name="Pure Developer",
        permissions={"project:read": True, "issue:read": True, "issue:update": True},
        is_active=True,
    )
    time_only_role = Role(
        id=uuid.uuid4(),
        tenant_id=tid,
        role_name="Timesheet Only",
        permissions={"project:read": True, "timesheet:write": True},
        is_active=True,
    )
    db.add_all([admin_role, dev_no_test_role, time_only_role])
    db.flush()

    admin_user = User(
        id=uuid.uuid4(),
        tenant_id=tid,
        email=f"admin-{tid.hex[:6]}@jobperm.test",
        first_name="Admin",
        last_name="User",
        password_hash="h",
        role_id=admin_role.id,
        is_active=True,
    )
    dev_user = User(
        id=uuid.uuid4(),
        tenant_id=tid,
        email=f"dev-{tid.hex[:6]}@jobperm.test",
        first_name="Dev",
        last_name="NoTest",
        password_hash="h",
        role_id=dev_no_test_role.id,
        is_active=True,
    )
    time_user = User(
        id=uuid.uuid4(),
        tenant_id=tid,
        email=f"time-{tid.hex[:6]}@jobperm.test",
        first_name="Time",
        last_name="Only",
        password_hash="h",
        role_id=time_only_role.id,
        is_active=True,
    )
    db.add_all([admin_user, dev_user, time_user])
    db.flush()

    project = Project(
        id=uuid.uuid4(),
        tenant_id=tid,
        name="JobPerm Project",
        project_name="JobPerm Project",
        project_code=f"JP{tid.hex[:4].upper()}",
        slug=f"jp-{tid.hex[:6]}",
        is_active=True,
        project_owner_id=admin_user.id,
        created_by=admin_user.id,
    )
    db.add(project)
    db.flush()

    for u in (admin_user, dev_user, time_user):
        db.add(
            ProjectMember(
                id=uuid.uuid4(),
                tenant_id=tid,
                project_id=project.id,
                user_id=u.id,
                project_role="Member",
                is_active=True,
            )
        )
    db.commit()
    for u in (admin_user, dev_user, time_user):
        db.refresh(u)
        _ = u.role

    issue_type = db.query(MasterDataOption).filter(
        MasterDataOption.tenant_id.is_(None), MasterDataOption.category == "ISSUE_TYPE"
    ).first()
    priority = db.query(MasterDataOption).filter(
        MasterDataOption.tenant_id.is_(None), MasterDataOption.category == "PRIORITY"
    ).first()

    try:
        client = _make_client(admin_user, tid)

        # 1. meta/options and /users return permissions
        meta_res = client.get("/api/v1/projects/meta/options")
        assert meta_res.status_code == 200
        meta_users = {u["id"]: u for u in meta_res.json()["users"]}
        assert meta_users[str(dev_user.id)]["permissions"]["issue:update"] is True

        # 2. Setting non-manager as project_owner_id fails with 400
        proj_res = client.post(
            "/api/v1/projects",
            json={
                "project_name": "Invalid Owner Project",
                "project_code": f"IO{tid.hex[:4].upper()}",
                "project_owner_id": str(time_user.id),
            },
        )
        assert proj_res.status_code == 400

        # 3. Assigning dev_user (no test_runs:execute) as Test Run runner fails with 400
        run_res = client.post(
            "/api/v1/test-runs",
            json={
                "project_id": str(project.id),
                "name": "Dev Runner Test",
                "assigned_to_user_id": str(dev_user.id),
            },
        )
        assert run_res.status_code == 400
        assert "execute test runs" in run_res.json()["detail"]

        # 4. Assigning time_user (no issue permissions) to an Issue fails with 400
        iss_res = client.post(
            "/api/v1/issues",
            json={
                "project_id": str(project.id),
                "issue_category": "ISSUE",
                "title": "Invalid Assignee Issue",
                "issue_type_id": str(issue_type.id),
                "priority_id": str(priority.id),
                "assignee_ids": [str(time_user.id)],
            },
        )
        assert iss_res.status_code == 400
        assert "work on issues/bugs" in iss_res.json()["detail"]
    finally:
        app.dependency_overrides.clear()
        db.rollback()
        db.execute(text("DELETE FROM project_members WHERE tenant_id = :t"), {"t": str(tid)})
        db.execute(text("DELETE FROM projects WHERE tenant_id = :t"), {"t": str(tid)})
        db.execute(text("DELETE FROM users WHERE tenant_id = :t"), {"t": str(tid)})
        db.execute(text("DELETE FROM roles WHERE tenant_id = :t"), {"t": str(tid)})
        db.execute(text("DELETE FROM tenants WHERE id = :t"), {"t": str(tid)})
        db.commit()
        db.close()
