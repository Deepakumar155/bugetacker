import uuid
from datetime import datetime, timedelta, timezone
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
from models.workflow import Workflow, WorkflowState, WorkflowTransition


def _make_client(user: User, tenant_id: uuid.UUID) -> TestClient:
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[get_current_tenant_id] = lambda: tenant_id
    return TestClient(app)


def test_transition_timelog_sla_and_analytics_reopen_rate():
    db: Session = SessionLocal()
    tid = uuid.uuid4()
    tenant = Tenant(
        id=tid,
        tenant_name=f"SLA {tid.hex[:6]}",
        slug=f"sla-{tid.hex[:6]}",
        is_active=True,
    )
    db.add(tenant)

    role = Role(
        id=uuid.uuid4(),
        tenant_id=tid,
        role_name="Admin",
        permissions={"admin": True},
        is_active=True,
    )
    db.add(role)
    db.flush()

    user = User(
        id=uuid.uuid4(),
        tenant_id=tid,
        email=f"admin-{tid.hex[:6]}@sla.test",
        first_name="SLA",
        last_name="Admin",
        password_hash="h",
        role_id=role.id,
        is_active=True,
    )
    db.add(user)
    db.flush()

    project = Project(
        id=uuid.uuid4(),
        tenant_id=tid,
        name="SLA Project",
        project_name="SLA Project",
        project_code=f"SL{tid.hex[:4].upper()}",
        slug=f"sl-{tid.hex[:6]}",
        is_active=True,
        project_owner_id=user.id,
        created_by=user.id,
    )
    db.add(project)
    db.flush()

    db.add(
        ProjectMember(
            id=uuid.uuid4(),
            tenant_id=tid,
            project_id=project.id,
            user_id=user.id,
            project_role="Owner",
            is_active=True,
        )
    )

    wf = Workflow(
        id=uuid.uuid4(),
        tenant_id=tid,
        name="SLA Bug WF",
        entity_type="BUG",
        is_default=True,
        is_active=True,
    )
    db.add(wf)
    db.flush()

    st_inprog = WorkflowState(
        id=uuid.uuid4(),
        workflow_id=wf.id,
        name="In Progress",
        state_category="IN_PROGRESS",
        is_initial=True,
        is_terminal=False,
        sort_order=1,
    )
    st_closed = WorkflowState(
        id=uuid.uuid4(),
        workflow_id=wf.id,
        name="Closed",
        state_category="CLOSED",
        is_initial=False,
        is_terminal=True,
        sort_order=2,
    )
    db.add_all([st_inprog, st_closed])
    db.flush()

    tr_close = WorkflowTransition(
        id=uuid.uuid4(),
        workflow_id=wf.id,
        from_state_id=st_inprog.id,
        to_state_id=st_closed.id,
        name="Fix & Close",
        requires_time_log=True,
    )
    tr_reopen = WorkflowTransition(
        id=uuid.uuid4(),
        workflow_id=wf.id,
        from_state_id=st_closed.id,
        to_state_id=st_inprog.id,
        name="Reopen Bug",
    )
    db.add_all([tr_close, tr_reopen])
    db.commit()
    db.refresh(user)
    _ = user.role

    issue_type = db.query(MasterDataOption).filter(
        MasterDataOption.tenant_id.is_(None), MasterDataOption.category == "ISSUE_TYPE", MasterDataOption.code == "BUG"
    ).first() or db.query(MasterDataOption).filter(
        MasterDataOption.tenant_id.is_(None), MasterDataOption.category == "ISSUE_TYPE"
    ).first()
    priority = db.query(MasterDataOption).filter(
        MasterDataOption.tenant_id.is_(None), MasterDataOption.category == "PRIORITY"
    ).first()
    severity = db.query(MasterDataOption).filter(
        MasterDataOption.tenant_id.is_(None), MasterDataOption.category == "SEVERITY"
    ).first()

    try:
        client = _make_client(user, tid)

        # 1. SLA settings GET/PUT
        sla_get = client.get("/api/v1/tenants/sla-settings")
        assert sla_get.status_code == 200
        assert sla_get.json()["reopen_grace_period_days"] == 7

        sla_put = client.put("/api/v1/tenants/sla-settings", json={"reopen_grace_period_days": 3})
        assert sla_put.status_code == 200
        assert sla_put.json()["reopen_grace_period_days"] == 3

        # 2. Create bug & transition with inline time_log
        bug_res = client.post(
            "/api/v1/issues",
            json={
                "project_id": str(project.id),
                "issue_category": "BUG",
                "title": "Reopen & TimeLog Bug",
                "issue_type_id": str(issue_type.id),
                "priority_id": str(priority.id),
                "severity_id": str(severity.id),
                "steps_to_reproduce": "1. Open app",
            },
        )
        assert bug_res.status_code == 201
        bug_id = bug_res.json()["id"]

        valid_res = client.get(f"/api/v1/issues/{bug_id}/transitions/valid")
        assert valid_res.status_code == 200
        assert valid_res.json()[0]["requires_time_log"] is True

        tr_res = client.post(
            f"/api/v1/issues/{bug_id}/transitions",
            json={
                "transition_id": str(tr_close.id),
                "time_log": {"hours": 2.5, "activity_type": "Bug Fixing"},
            },
        )
        assert tr_res.status_code == 200
        assert float(tr_res.json()["actual_hours"]) == 2.5

        # 3. Reopen within grace period -> succeeds, and Analytics Reopen Rate is 100.0%
        reopen_res = client.post(
            f"/api/v1/issues/{bug_id}/transitions",
            json={"transition_id": str(tr_reopen.id)},
        )
        assert reopen_res.status_code == 200

        analytics_res = client.get("/api/v1/analytics/overview?days=30")
        assert analytics_res.status_code == 200
        kpis = analytics_res.json()["kpis"]
        assert kpis["reopened_count"] == 1
        assert kpis["reopen_rate"] == 100.0

        # 4. Close again and backdate closed_at by 5 days (> 3-day SLA) -> reopen rejected (400)
        tr_res2 = client.post(
            f"/api/v1/issues/{bug_id}/transitions",
            json={"transition_id": str(tr_close.id)},
        )
        assert tr_res2.status_code == 200
        old_closed = datetime.now(timezone.utc) - timedelta(days=5)
        db.execute(
            text("UPDATE issues SET closed_at = :c WHERE id = :i"),
            {"c": old_closed, "i": bug_id},
        )
        db.commit()

        reopen_blocked = client.post(
            f"/api/v1/issues/{bug_id}/transitions",
            json={"transition_id": str(tr_reopen.id)},
        )
        assert reopen_blocked.status_code == 400
        assert "3 days" in reopen_blocked.json()["detail"]
    finally:
        app.dependency_overrides.clear()
        db.rollback()
        db.execute(text("DELETE FROM time_logs WHERE tenant_id = :t"), {"t": str(tid)})
        db.execute(text("DELETE FROM issue_comments WHERE tenant_id = :t"), {"t": str(tid)})
        db.execute(text("DELETE FROM issue_history WHERE tenant_id = :t"), {"t": str(tid)})
        db.execute(text("DELETE FROM issues WHERE tenant_id = :t"), {"t": str(tid)})
        db.execute(text("DELETE FROM project_members WHERE tenant_id = :t"), {"t": str(tid)})
        db.execute(text("DELETE FROM projects WHERE tenant_id = :t"), {"t": str(tid)})
        db.execute(text("UPDATE workflows SET is_active = false WHERE tenant_id = :t"), {"t": str(tid)})
        db.execute(text("DELETE FROM workflow_transitions WHERE workflow_id IN (SELECT id FROM workflows WHERE tenant_id = :t)"), {"t": str(tid)})
        db.execute(text("DELETE FROM workflow_states WHERE workflow_id IN (SELECT id FROM workflows WHERE tenant_id = :t)"), {"t": str(tid)})
        db.execute(text("DELETE FROM workflows WHERE tenant_id = :t"), {"t": str(tid)})
        db.execute(text("DELETE FROM users WHERE tenant_id = :t"), {"t": str(tid)})
        db.execute(text("DELETE FROM roles WHERE tenant_id = :t"), {"t": str(tid)})
        db.execute(text("DELETE FROM tenants WHERE id = :t"), {"t": str(tid)})
        db.commit()
        db.close()
