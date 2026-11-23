import uuid
from decimal import Decimal
from datetime import date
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
from models.issue import Issue
from models.master_data import MasterDataOption
from models.workflow import Workflow, WorkflowState
from models.time_log import TimeLog


def _make_client(user: User, tenant_id: uuid.UUID) -> TestClient:
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[get_current_tenant_id] = lambda: tenant_id
    from core.config import settings
    settings.RATE_LIMIT_ENABLED = False
    return TestClient(app, raise_server_exceptions=True)


def test_time_logs_and_timesheet_lifecycle():
    db: Session = SessionLocal()
    tenant_id = uuid.uuid4()
    project_id = uuid.uuid4()

    tenant = Tenant(
        id=tenant_id,
        tenant_name=f"Time Tenant {tenant_id.hex[:6]}",
        slug=f"time-{tenant_id.hex[:6]}",
        is_active=True,
    )
    db.add(tenant)
    db.commit()

    # Insert project into projects table
    db.execute(
        text("""
            INSERT INTO projects (id, tenant_id, name, slug, is_active, created_at, updated_at)
            VALUES (:id, :tenant_id, :name, :slug, true, now(), now())
        """),
        {"id": str(project_id), "tenant_id": str(tenant_id), "name": "Time Tracker Project", "slug": f"ttp-{tenant_id.hex[:4]}"}
    )

    admin_role = Role(
        id=uuid.uuid4(),
        role_name="Admin",
        tenant_id=tenant_id,
        permissions={"admin": True},
        is_active=True,
    )
    db.add(admin_role)

    user = User(
        id=uuid.uuid4(),
        email=f"dev@{tenant.slug}.com",
        first_name="Time",
        last_name="Tester",
        password_hash="testpass",
        tenant_id=tenant_id,
        role_id=admin_role.id,
        is_active=True,
    )
    db.add(user)

    # Master data options for Issue
    mdo_type = MasterDataOption(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        category="ISSUE_TYPE",
        code=f"BUG_{tenant_id.hex[:4]}",
        display_name="Bug",
        is_active=True,
    )
    db.add(mdo_type)

    mdo_prio = MasterDataOption(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        category="PRIORITY",
        code=f"HIGH_{tenant_id.hex[:4]}",
        display_name="High",
        is_active=True,
    )
    db.add(mdo_prio)

    wf = Workflow(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        name="Bug Workflow",
        entity_type="ISSUE",
        is_active=True,
    )
    db.add(wf)

    wf_state = WorkflowState(
        id=uuid.uuid4(),
        workflow_id=wf.id,
        name="Open",
        state_category="OPEN",
        is_initial=True,
    )
    db.add(wf_state)

    issue = Issue(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        project_id=project_id,
        issue_category="ISSUE",
        issue_key="TTP-1",
        issue_number=1,
        title="Crash on payment checkout",
        issue_type_id=mdo_type.id,
        priority_id=mdo_prio.id,
        workflow_id=wf.id,
        current_state_id=wf_state.id,
        reporter_id=user.id,
        assignee_id=user.id,
        estimated_hours=Decimal("8.00"),
        actual_hours=Decimal("0.00"),
    )
    db.add(issue)
    db.commit()

    client = _make_client(user, tenant_id)

    try:
        # 1. Log Time on Issue
        log_payload = {
            "issue_id": str(issue.id),
            "spent_date": str(date.today()),
            "hours": 3.5,
            "activity_type": "Investigation",
            "description": "Reproduced stack overflow on checkout button",
        }
        res = client.post("/api/v1/time-logs", json=log_payload)
        assert res.status_code == 201, res.text
        log1 = res.json()
        assert float(log1["hours"]) == 3.5
        assert log1["issue_key"] == "TTP-1"
        assert log1["activity_type"] == "Investigation"
        log1_id = log1["id"]

        # Verify issue actual_hours recomputed to 3.5
        db.refresh(issue)
        assert float(issue.actual_hours) == 3.5

        # 2. Log second time entry
        log_payload2 = {
            "issue_id": str(issue.id),
            "spent_date": str(date.today()),
            "hours": 1.5,
            "activity_type": "Bug Fixing",
            "description": "Patched recursive event handler",
        }
        res2 = client.post("/api/v1/time-logs", json=log_payload2)
        assert res2.status_code == 201
        log2 = res2.json()
        log2_id = log2["id"]

        db.refresh(issue)
        assert float(issue.actual_hours) == 5.0

        # 3. List Time Logs for Issue
        res_list = client.get(f"/api/v1/issues/{issue.id}/time-logs")
        assert res_list.status_code == 200
        issue_logs = res_list.json()
        assert len(issue_logs) == 2

        # 4. Timesheet Summary
        res_summary = client.get("/api/v1/time-logs/summary")
        assert res_summary.status_code == 200
        summary = res_summary.json()
        assert summary["total_hours"] == 5.0
        assert summary["total_entries"] == 2
        assert len(summary["by_user"]) >= 1
        assert summary["by_user"][0]["hours"] == 5.0
        assert len(summary["by_activity"]) == 2

        # 5. Update Time Log
        res_upd = client.put(f"/api/v1/time-logs/{log1_id}", json={
            "hours": 4.0,
            "description": "Investigation took a bit longer",
        })
        assert res_upd.status_code == 200
        assert float(res_upd.json()["hours"]) == 4.0

        db.refresh(issue)
        assert float(issue.actual_hours) == 5.5

        # 6. Delete Time Log
        res_del = client.delete(f"/api/v1/time-logs/{log2_id}")
        assert res_del.status_code == 204

        db.refresh(issue)
        assert float(issue.actual_hours) == 4.0

    finally:
        app.dependency_overrides.clear()
        db.query(TimeLog).filter(TimeLog.tenant_id == tenant_id).delete()
        db.query(Issue).filter(Issue.tenant_id == tenant_id).delete()
        # Mark workflow inactive so trigger won't fail when deleting states
        db.query(Workflow).filter(Workflow.tenant_id == tenant_id).update({"is_active": False})
        db.commit()
        db.query(WorkflowState).filter(WorkflowState.workflow_id == wf.id).delete()
        db.query(Workflow).filter(Workflow.tenant_id == tenant_id).delete()
        db.query(MasterDataOption).filter(MasterDataOption.tenant_id == tenant_id).delete()
        db.query(User).filter(User.tenant_id == tenant_id).delete()
        db.query(Role).filter(Role.tenant_id == tenant_id).delete()
        db.execute(text("DELETE FROM projects WHERE id = :pid"), {"pid": str(project_id)})
        db.query(Tenant).filter(Tenant.id == tenant_id).delete()
        db.commit()
        db.close()
