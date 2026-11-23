import uuid
from decimal import Decimal
from datetime import date, datetime, timezone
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


def test_analytics_overview():
    db: Session = SessionLocal()
    tenant_id = uuid.uuid4()
    project_id = uuid.uuid4()

    tenant = Tenant(
        id=tenant_id,
        tenant_name=f"Analytics Tenant {tenant_id.hex[:6]}",
        slug=f"analytics-{tenant_id.hex[:6]}",
        is_active=True,
    )
    db.add(tenant)
    db.commit()

    db.execute(
        text("""
            INSERT INTO projects (id, tenant_id, name, slug, is_active, created_at, updated_at)
            VALUES (:id, :tenant_id, :name, :slug, true, now(), now())
        """),
        {"id": str(project_id), "tenant_id": str(tenant_id), "name": "Analytics Proj", "slug": f"ap-{tenant_id.hex[:4]}"}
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
        email=f"analyst@{tenant.slug}.com",
        first_name="Data",
        last_name="Analyst",
        password_hash="testpass",
        tenant_id=tenant_id,
        role_id=admin_role.id,
        is_active=True,
    )
    db.add(user)

    mdo_type = MasterDataOption(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        category="ISSUE_TYPE",
        code=f"AN_BUG_{tenant_id.hex[:4]}",
        display_name="Bug",
        is_active=True,
    )
    mdo_prio = MasterDataOption(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        category="PRIORITY",
        code=f"AN_HIGH_{tenant_id.hex[:4]}",
        display_name="High",
        is_active=True,
    )
    mdo_sev = MasterDataOption(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        category="SEVERITY",
        code=f"AN_CRIT_{tenant_id.hex[:4]}",
        display_name="Critical",
        is_active=True,
    )
    db.add_all([mdo_type, mdo_prio, mdo_sev])

    wf = Workflow(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        name="Analytics WF",
        entity_type="ISSUE",
        is_active=True,
    )
    db.add(wf)
    db.commit()

    wf_open = WorkflowState(
        id=uuid.uuid4(),
        workflow_id=wf.id,
        name="Open",
        state_category="OPEN",
        is_initial=True,
    )
    wf_closed = WorkflowState(
        id=uuid.uuid4(),
        workflow_id=wf.id,
        name="Closed",
        state_category="CLOSED",
    )
    db.add_all([wf_open, wf_closed])
    db.commit()

    # Create 2 issues
    iss1 = Issue(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        project_id=project_id,
        issue_category="ISSUE",
        issue_key="ANP-1",
        issue_number=1,
        title="First issue (reopened)",
        issue_type_id=mdo_type.id,
        priority_id=mdo_prio.id,
        severity_id=mdo_sev.id,
        workflow_id=wf.id,
        current_state_id=wf_open.id,
        reporter_id=user.id,
        assignee_id=user.id,
        estimated_hours=Decimal("4.00"),
        actual_hours=Decimal("2.00"),
        closed_at=datetime.now(timezone.utc),
    )
    iss2 = Issue(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        project_id=project_id,
        issue_category="ISSUE",
        issue_key="ANP-2",
        issue_number=2,
        title="Second closed issue",
        issue_type_id=mdo_type.id,
        priority_id=mdo_prio.id,
        severity_id=mdo_sev.id,
        workflow_id=wf.id,
        current_state_id=wf_closed.id,
        reporter_id=user.id,
        assignee_id=user.id,
        estimated_hours=Decimal("8.00"),
        actual_hours=Decimal("5.00"),
        closed_at=datetime.now(timezone.utc),
    )
    db.add_all([iss1, iss2])
    db.commit()

    # Time log
    tl = TimeLog(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        project_id=project_id,
        issue_id=iss1.id,
        user_id=user.id,
        spent_date=date.today(),
        hours=Decimal("3.50"),
        activity_type="Bug Fixing",
        description="Fixing issue 1",
    )
    db.add(tl)
    db.commit()

    client = _make_client(user, tenant_id)

    try:
        res = client.get("/api/v1/analytics/overview?days=30")
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["time_window_days"] == 30
        assert data["kpis"]["total_issues"] == 2
        assert data["kpis"]["closed_issues"] == 1
        assert data["kpis"]["open_issues"] == 1
        assert data["kpis"]["resolution_rate"] == 50.0
        assert data["kpis"]["reopened_count"] == 1
        assert data["kpis"]["total_logged_hours"] == 3.5
        assert len(data["bugs_by_priority"]) >= 1
        assert len(data["bugs_by_severity"]) >= 1
        assert len(data["project_health"]) == 1
        assert data["project_health"][0]["project_name"] == "Analytics Proj"
        assert len(data["top_contributors"]) >= 1
    finally:
        app.dependency_overrides.clear()
        db.query(TimeLog).filter(TimeLog.tenant_id == tenant_id).delete()
        db.query(Issue).filter(Issue.tenant_id == tenant_id).delete()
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
