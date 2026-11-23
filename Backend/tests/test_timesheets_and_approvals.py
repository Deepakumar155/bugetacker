import uuid
from decimal import Decimal
from datetime import date, timedelta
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
from models.time_log import TimeLog, Timesheet
from models.approval_config import ApprovalConfig


def _set_user(user: User):
    app.dependency_overrides[get_current_user] = lambda: user


def _make_client(user: User, tenant_id: uuid.UUID) -> TestClient:
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[get_current_tenant_id] = lambda: tenant_id
    from core.config import settings
    settings.RATE_LIMIT_ENABLED = False
    return TestClient(app, raise_server_exceptions=True)


def test_timesheet_generation_approval_workflow_and_locking():
    db: Session = SessionLocal()
    tenant_id = uuid.uuid4()
    project_id = uuid.uuid4()

    tenant = Tenant(
        id=tenant_id,
        tenant_name=f"Timesheet Tenant {tenant_id.hex[:6]}",
        slug=f"ts-{tenant_id.hex[:6]}",
        is_active=True,
    )
    db.add(tenant)
    db.commit()

    db.execute(
        text("""
            INSERT INTO projects (id, tenant_id, name, slug, is_active, created_at, updated_at)
            VALUES (:id, :tenant_id, :name, :slug, true, now(), now())
        """),
        {"id": str(project_id), "tenant_id": str(tenant_id), "name": "Timesheet Project", "slug": f"tsp-{tenant_id.hex[:4]}"}
    )

    admin_role = Role(
        id=uuid.uuid4(),
        role_name="Admin",
        tenant_id=tenant_id,
        permissions={"admin": True},
        is_active=True,
    )
    manager_role = Role(
        id=uuid.uuid4(),
        role_name="Engineering Manager",
        tenant_id=tenant_id,
        permissions={"timesheet:approve": True, "timesheet:read": True},
        is_active=True,
    )
    dev_role = Role(
        id=uuid.uuid4(),
        role_name="Developer",
        tenant_id=tenant_id,
        permissions={"timesheet:write": True, "timesheet:read": True},
        is_active=True,
    )
    db.add_all([admin_role, manager_role, dev_role])
    db.commit()

    admin_user = User(
        id=uuid.uuid4(),
        email=f"admin@{tenant.slug}.com",
        first_name="Admin",
        last_name="Boss",
        password_hash="testpass",
        tenant_id=tenant_id,
        role_id=admin_role.id,
        is_active=True,
    )
    manager_user = User(
        id=uuid.uuid4(),
        email=f"manager@{tenant.slug}.com",
        first_name="Team",
        last_name="Lead",
        password_hash="testpass",
        tenant_id=tenant_id,
        role_id=manager_role.id,
        is_active=True,
    )
    dev_user = User(
        id=uuid.uuid4(),
        email=f"dev@{tenant.slug}.com",
        first_name="Coder",
        last_name="Smith",
        password_hash="testpass",
        tenant_id=tenant_id,
        role_id=dev_role.id,
        is_active=True,
    )
    db.add_all([admin_user, manager_user, dev_user])
    db.commit()

    # Master Data & Issue for logging
    mdo_type = MasterDataOption(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        category="ISSUE_TYPE",
        code=f"TS_TASK_{tenant_id.hex[:4]}",
        display_name="Task",
        is_active=True,
    )
    mdo_prio = MasterDataOption(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        category="PRIORITY",
        code=f"TS_MED_{tenant_id.hex[:4]}",
        display_name="Medium",
        is_active=True,
    )
    db.add_all([mdo_type, mdo_prio])

    wf = Workflow(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        name="TS Workflow",
        entity_type="ISSUE",
        is_active=True,
    )
    db.add(wf)
    db.commit()

    wf_state = WorkflowState(
        id=uuid.uuid4(),
        workflow_id=wf.id,
        name="Active",
        state_category="OPEN",
        is_initial=True,
    )
    db.add(wf_state)
    db.commit()

    issue = Issue(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        project_id=project_id,
        issue_category="ISSUE",
        issue_key="TSP-10",
        issue_number=10,
        title="Develop Timesheet Module",
        issue_type_id=mdo_type.id,
        priority_id=mdo_prio.id,
        workflow_id=wf.id,
        current_state_id=wf_state.id,
        reporter_id=admin_user.id,
        assignee_id=dev_user.id,
        estimated_hours=Decimal("40.00"),
        actual_hours=Decimal("0.00"),
    )
    db.add(issue)
    db.commit()

    client = _make_client(dev_user, tenant_id)

    try:
        start_dt = date.today() - timedelta(days=6)
        end_dt = date.today()

        # 1. Dev logs 2 entries
        r1 = client.post("/api/v1/time-logs", json={
            "issue_id": str(issue.id),
            "spent_date": str(start_dt),
            "hours": 4.5,
            "activity_type": "Development",
            "description": "Initial scaffolding",
        })
        assert r1.status_code == 201, r1.text
        log1_id = r1.json()["id"]

        r2 = client.post("/api/v1/time-logs", json={
            "issue_id": str(issue.id),
            "spent_date": str(end_dt),
            "hours": 3.5,
            "activity_type": "Code Review",
            "description": "Addressing comments",
        })
        assert r2.status_code == 201, r2.text
        log2_id = r2.json()["id"]

        # 2. Dev generates a timesheet for this period
        gen_res = client.post("/api/v1/timesheets/generate", json={
            "period_start": str(start_dt),
            "period_end": str(end_dt),
            "notes": "Weekly sprint 42 timesheet",
        })
        assert gen_res.status_code == 201, gen_res.text
        ts_data = gen_res.json()
        assert float(ts_data["total_hours"]) == 8.0
        assert ts_data["status"] == "DRAFT"
        ts_id = ts_data["id"]

        # Verify time logs now have timesheet_id set
        db.refresh(db.query(TimeLog).filter(TimeLog.id == uuid.UUID(log1_id)).first())
        log1_record = db.query(TimeLog).filter(TimeLog.id == uuid.UUID(log1_id)).first()
        assert log1_record.timesheet_id == uuid.UUID(ts_id)

        # 3. Configure Approval Workflow for TIMESHEET entity -> manager_role
        appr_config = ApprovalConfig(
            id=uuid.uuid4(),
            tenant_id=tenant_id,
            entity_type="TIMESHEET",
            event_name="submit",
            approver_role_ids=[str(manager_role.id)],
            is_active=True,
        )
        db.add(appr_config)
        db.commit()

        # 4. Dev submits timesheet
        sub_res = client.post(f"/api/v1/timesheets/{ts_id}/submit")
        assert sub_res.status_code == 200, sub_res.text
        submitted_data = sub_res.json()
        assert submitted_data["status"] == "SUBMITTED"
        assert submitted_data["approver_role_id"] == str(manager_role.id)

        # 5. Non-admin self-approval should be rejected (even if dev was somehow granted manager role)
        # Verify self-approval rejection: dev tries to approve own timesheet
        self_appr_res = client.post(f"/api/v1/timesheets/{ts_id}/approve")
        assert self_appr_res.status_code in (400, 403), self_appr_res.text

        # 6. Manager checks pending approvals
        _set_user(manager_user)
        pending_res = client.get("/api/v1/timesheets/pending-approvals")
        assert pending_res.status_code == 200
        pending_list = pending_res.json()
        assert len(pending_list) >= 1
        assert any(t["id"] == ts_id for t in pending_list)

        # 7. Manager rejects first to test rejection flow
        _set_user(manager_user)
        rej_res = client.post(f"/api/v1/timesheets/{ts_id}/reject", json={
            "reason": "Please attach details on sprint ticket"
        })
        assert rej_res.status_code == 200, rej_res.text
        assert rej_res.json()["status"] == "REJECTED"
        assert rej_res.json()["rejection_reason"] == "Please attach details on sprint ticket"

        # 8. Dev re-submits after fixing/updating
        _set_user(dev_user)
        sub_res2 = client.post(f"/api/v1/timesheets/{ts_id}/submit")
        assert sub_res2.status_code == 200
        assert sub_res2.json()["status"] == "SUBMITTED"

        # 9. Manager approves timesheet
        _set_user(manager_user)
        appr_res = client.post(f"/api/v1/timesheets/{ts_id}/approve")
        assert appr_res.status_code == 200, appr_res.text
        approved_data = appr_res.json()
        assert approved_data["status"] == "APPROVED"
        assert approved_data["approved_by_id"] == str(manager_user.id)

        # 10. Verify time log lock: cannot edit or delete log when linked timesheet is APPROVED
        _set_user(dev_user)
        edit_locked_res = client.put(f"/api/v1/time-logs/{log1_id}", json={
            "hours": 10.0,
            "description": "Attempt illegal edit"
        })
        assert edit_locked_res.status_code == 400
        assert "approved timesheet" in edit_locked_res.text.lower()

        del_locked_res = client.delete(f"/api/v1/time-logs/{log1_id}")
        assert del_locked_res.status_code == 400
        assert "approved timesheet" in del_locked_res.text.lower()

    finally:
        app.dependency_overrides.clear()
        db.query(ApprovalConfig).filter(ApprovalConfig.tenant_id == tenant_id).delete()
        db.query(TimeLog).filter(TimeLog.tenant_id == tenant_id).delete()
        db.query(Timesheet).filter(Timesheet.tenant_id == tenant_id).delete()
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
