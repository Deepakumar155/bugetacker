from datetime import date
from decimal import Decimal
import uuid
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.main import app
from core.config import settings
from core.database import engine, get_db
from core.dependencies import get_current_tenant_id, get_current_user
from models.issue import Issue
from models.master_data import MasterDataOption
from models.role import Role
from models.tenant import Tenant
from models.time_log import TimeLog, Timesheet
from models.user import User
from models.workflow import Workflow, WorkflowState


def _isolated_pg_session():
    connection = engine.connect()
    outer_tx = connection.begin()
    db = Session(bind=connection, join_transaction_mode="create_savepoint")
    return connection, outer_tx, db


def _as_user(db: Session, user: User, tenant_id: uuid.UUID) -> TestClient:
    settings.RATE_LIMIT_ENABLED = False
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[get_current_tenant_id] = lambda: tenant_id
    return TestClient(app, raise_server_exceptions=True)


def _setup_workspace(db: Session):
    tenant_id = uuid.uuid4()
    project_id = uuid.uuid4()
    tenant = Tenant(
        id=tenant_id,
        tenant_name=f"Approval Tenant {tenant_id.hex[:6]}",
        slug=f"appr-{tenant_id.hex[:6]}",
        is_active=True,
    )
    db.add(tenant)
    db.flush()

    db.execute(
        text(
            """
            INSERT INTO projects (id, tenant_id, name, slug, is_active, created_at, updated_at)
            VALUES (:id, :tenant_id, :name, :slug, true, now(), now())
            """
        ),
        {
            "id": str(project_id),
            "tenant_id": str(tenant_id),
            "name": "Approval Test Project",
            "slug": f"appr-proj-{tenant_id.hex[:5]}",
        },
    )

    admin_role = Role(
        id=uuid.uuid4(),
        role_name="Admin",
        tenant_id=tenant_id,
        permissions={"admin": True},
        is_active=True,
    )
    hr_role = Role(
        id=uuid.uuid4(),
        role_name="HR",
        tenant_id=tenant_id,
        permissions={"issue:read": True, "approval:read": True},
        is_active=True,
    )
    emp_role = Role(
        id=uuid.uuid4(),
        role_name="Employee",
        tenant_id=tenant_id,
        permissions={
            "issue:read": True,
            "issue:transition": True,
            "timesheet:read": True,
            "timesheet:write": True,
        },
        is_active=True,
    )
    db.add_all([admin_role, hr_role, emp_role])
    db.flush()

    admin_user = User(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        role_id=admin_role.id,
        email=f"admin-{tenant_id.hex[:5]}@example.com",
        password_hash="x",
        first_name="Admin",
        last_name="Owner",
        is_active=True,
    )
    hr_user = User(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        role_id=hr_role.id,
        email=f"hr-{tenant_id.hex[:5]}@example.com",
        password_hash="x",
        first_name="Hannah",
        last_name="HR",
        is_active=True,
    )
    vickey = User(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        role_id=emp_role.id,
        email=f"vickey-{tenant_id.hex[:5]}@example.com",
        password_hash="x",
        first_name="Vickey",
        last_name="Manager",
        is_active=True,
    )
    submitter = User(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        role_id=emp_role.id,
        email=f"dev-{tenant_id.hex[:5]}@example.com",
        password_hash="x",
        first_name="Dev",
        last_name="Submitter",
        is_active=True,
    )
    bystander = User(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        role_id=emp_role.id,
        email=f"other-{tenant_id.hex[:5]}@example.com",
        password_hash="x",
        first_name="Other",
        last_name="User",
        is_active=True,
    )
    db.add_all([admin_user, hr_user, vickey, submitter, bystander])
    db.flush()

    return {
        "tenant_id": tenant_id,
        "project_id": project_id,
        "admin_role": admin_role,
        "hr_role": hr_role,
        "emp_role": emp_role,
        "admin_user": admin_user,
        "hr_user": hr_user,
        "vickey": vickey,
        "submitter": submitter,
        "bystander": bystander,
    }


def test_role_and_specific_person_multi_step_issue_approval():
    connection, outer_tx, db = _isolated_pg_session()
    try:
        ws = _setup_workspace(db)
        tid = ws["tenant_id"]

        issue_wf = (
            db.query(Workflow)
            .filter(Workflow.entity_type == "ISSUE", Workflow.tenant_id.is_(None), Workflow.is_active.is_(True))
            .first()
        )
        assert issue_wf is not None
        init_state = (
            db.query(WorkflowState)
            .filter(WorkflowState.workflow_id == issue_wf.id, WorkflowState.is_initial.is_(True))
            .first()
        )
        task_type = (
            db.query(MasterDataOption)
            .filter(MasterDataOption.category == "ISSUE_TYPE", MasterDataOption.tenant_id.is_(None))
            .first()
        )
        med_prio = (
            db.query(MasterDataOption)
            .filter(MasterDataOption.category == "PRIORITY", MasterDataOption.tenant_id.is_(None))
            .first()
        )
        assert init_state and task_type and med_prio

        issue = Issue(
            id=uuid.uuid4(),
            tenant_id=tid,
            project_id=ws["project_id"],
            issue_category="ISSUE",
            issue_key=f"APR-{tid.hex[:4].upper()}-1",
            issue_number=1,
            title="Approve deployment config",
            issue_type_id=task_type.id,
            priority_id=med_prio.id,
            workflow_id=issue_wf.id,
            current_state_id=init_state.id,
            reporter_id=ws["submitter"].id,
            is_deleted=False,
        )
        db.add(issue)
        db.flush()

        # 1. Admin creates person-only rule and mixed (Role -> Specific Person) sequential rule
        client = _as_user(db, ws["admin_user"], tid)
        person_only_res = client.post(
            "/api/v1/approval-configs",
            json={
                "entity_type": "BUG",
                "event_name": "close",
                "approval_steps": [
                    {
                        "step_order": 1,
                        "approver_type": "USER",
                        "rule_type": "ANY",
                        "approver_role_ids": [],
                        "approver_user_ids": [str(ws["vickey"].id)],
                    }
                ],
                "is_active": True,
            },
        )
        assert person_only_res.status_code == 201, person_only_res.text
        person_cfg = person_only_res.json()
        assert person_cfg["approver_role_ids"] == []
        assert person_cfg["approver_user_ids"] == [str(ws["vickey"].id)]
        assert person_cfg["approval_steps"][0]["approver_type"] == "USER"
        assert person_cfg["approval_steps"][0]["approver_users"][0]["name"] == "Vickey Manager"

        mixed_res = client.post(
            "/api/v1/approval-configs",
            json={
                "entity_type": "ISSUE",
                "event_name": "start_progress",
                "approval_steps": [
                    {
                        "step_order": 1,
                        "approver_type": "ROLE",
                        "rule_type": "ANY",
                        "approver_role_ids": [str(ws["hr_role"].id)],
                        "approver_user_ids": [],
                    },
                    {
                        "step_order": 2,
                        "approver_type": "USER",
                        "rule_type": "ALL",
                        "approver_role_ids": [],
                        "approver_user_ids": [str(ws["vickey"].id)],
                    },
                ],
                "is_active": True,
            },
        )
        assert mixed_res.status_code == 201, mixed_res.text
        mixed_cfg = mixed_res.json()
        assert len(mixed_cfg["approval_steps"]) == 2
        assert mixed_cfg["approval_steps"][0]["approver_type"] == "ROLE"
        assert mixed_cfg["approval_steps"][1]["approver_type"] == "USER"

        # 2. Submitter checks available transitions preview & submits approval request
        sub_client = _as_user(db, ws["submitter"], tid)
        trans_res = sub_client.get(f"/api/v1/issues/{issue.id}/transitions/valid")
        assert trans_res.status_code == 200
        start_tr = next(t for t in trans_res.json() if t["name"] == "Start Progress")
        assert start_tr["requires_approval"] is True
        assert start_tr["approval_steps"][0]["approver_roles"] == ["HR"]
        assert start_tr["approval_steps"][1]["approver_users"] == ["Vickey Manager"]

        req_res = sub_client.post(
            f"/api/v1/issues/{issue.id}/request-approval",
            json={"transition_id": start_tr["id"], "comment": "Please review"},
        )
        assert req_res.status_code == 201, req_res.text
        rows = sorted(req_res.json(), key=lambda r: r["step_order"])
        assert len(rows) == 2
        step1, step2 = rows
        assert step1["approver_role_name"] == "HR"
        assert step1["approver_user_id"] is None
        assert step2["approver_user_id"] == str(ws["vickey"].id)
        assert step2["approver_user_name"] == "Vickey Manager"

        # 3. Step 2 cannot decide before Step 1
        vickey_client = _as_user(db, ws["vickey"], tid)
        early_res = vickey_client.post(
            f"/api/v1/workflows/approvals/{step2['id']}/decision",
            json={"decision": "APPROVED"},
        )
        assert early_res.status_code == 400

        # 4. HR approves Step 1
        hr_client = _as_user(db, ws["hr_user"], tid)
        s1_res = hr_client.post(
            f"/api/v1/workflows/approvals/{step1['id']}/decision",
            json={"decision": "APPROVED"},
        )
        assert s1_res.status_code == 200, s1_res.text
        assert s1_res.json()["all_steps_approved"] is False

        # 5. Another employee (same role as Vickey) is denied from deciding Step 2
        other_client = _as_user(db, ws["bystander"], tid)
        deny_res = other_client.post(
            f"/api/v1/workflows/approvals/{step2['id']}/decision",
            json={"decision": "APPROVED"},
        )
        assert deny_res.status_code == 403

        # 6. Assigned person Vickey approves Step 2 -> completes batch and transitions issue
        vickey_client = _as_user(db, ws["vickey"], tid)
        s2_res = vickey_client.post(
            f"/api/v1/workflows/approvals/{step2['id']}/decision",
            json={"decision": "APPROVED", "decision_notes": "Approved by Vickey"},
        )
        assert s2_res.status_code == 200, s2_res.text
        assert s2_res.json()["all_steps_approved"] is True
        assert s2_res.json()["batch_status"] == "APPROVED"

        db.refresh(issue)
        assert issue.current_state_id == uuid.UUID(start_tr["to_state_id"])

        # 7. Self-approval safeguard when submitter is sole approver on a USER step
        self_rule_res = _as_user(db, ws["admin_user"], tid).put(
            f"/api/v1/approval-configs/{mixed_cfg['id']}",
            json={
                "approval_steps": [
                    {
                        "step_order": 1,
                        "approver_type": "USER",
                        "rule_type": "ANY",
                        "approver_role_ids": [],
                        "approver_user_ids": [str(ws["submitter"].id)],
                    }
                ]
            },
        )
        assert self_rule_res.status_code == 200
        issue2 = Issue(
            id=uuid.uuid4(),
            tenant_id=tid,
            project_id=ws["project_id"],
            issue_category="ISSUE",
            issue_key=f"APR-{tid.hex[:4].upper()}-2",
            issue_number=2,
            title="Self approval blocked test",
            issue_type_id=task_type.id,
            priority_id=med_prio.id,
            workflow_id=issue_wf.id,
            current_state_id=init_state.id,
            reporter_id=ws["submitter"].id,
            is_deleted=False,
        )
        db.add(issue2)
        db.flush()
        blocked_res = _as_user(db, ws["submitter"], tid).post(
            f"/api/v1/issues/{issue2.id}/request-approval",
            json={"transition_id": start_tr["id"]},
        )
        assert blocked_res.status_code == 400
    finally:
        app.dependency_overrides.clear()
        db.close()
        outer_tx.rollback()
        connection.close()


def test_timesheet_person_assigned_approval():
    connection, outer_tx, db = _isolated_pg_session()
    try:
        ws = _setup_workspace(db)
        tid = ws["tenant_id"]

        # Configure TIMESHEET submit approval to specific person Vickey (without timesheet:approve role perm)
        cfg_res = _as_user(db, ws["admin_user"], tid).post(
            "/api/v1/approval-configs",
            json={
                "entity_type": "TIMESHEET",
                "event_name": "submit",
                "approval_steps": [
                    {
                        "step_order": 1,
                        "approver_type": "USER",
                        "rule_type": "ANY",
                        "approver_role_ids": [],
                        "approver_user_ids": [str(ws["vickey"].id)],
                    }
                ],
                "is_active": True,
            },
        )
        assert cfg_res.status_code == 201, cfg_res.text

        issue_wf = (
            db.query(Workflow)
            .filter(Workflow.entity_type == "ISSUE", Workflow.tenant_id.is_(None), Workflow.is_active.is_(True))
            .first()
        )
        init_state = (
            db.query(WorkflowState)
            .filter(WorkflowState.workflow_id == issue_wf.id, WorkflowState.is_initial.is_(True))
            .first()
        )
        task_type = (
            db.query(MasterDataOption)
            .filter(MasterDataOption.category == "ISSUE_TYPE", MasterDataOption.tenant_id.is_(None))
            .first()
        )
        med_prio = (
            db.query(MasterDataOption)
            .filter(MasterDataOption.category == "PRIORITY", MasterDataOption.tenant_id.is_(None))
            .first()
        )
        ts_issue = Issue(
            id=uuid.uuid4(),
            tenant_id=tid,
            project_id=ws["project_id"],
            issue_category="ISSUE",
            issue_key=f"TS-{tid.hex[:4].upper()}-1",
            issue_number=1,
            title="Timesheet logged task",
            issue_type_id=task_type.id,
            priority_id=med_prio.id,
            workflow_id=issue_wf.id,
            current_state_id=init_state.id,
            reporter_id=ws["submitter"].id,
            is_deleted=False,
        )
        db.add(ts_issue)
        db.flush()

        work_day = date.today()
        db.add(
            TimeLog(
                id=uuid.uuid4(),
                tenant_id=tid,
                project_id=ws["project_id"],
                issue_id=ts_issue.id,
                user_id=ws["submitter"].id,
                spent_date=work_day,
                hours=Decimal("4.0"),
                activity_type="Development",
                description="Worked on feature",
            )
        )
        db.flush()

        sub_client = _as_user(db, ws["submitter"], tid)
        gen_res = sub_client.post(
            "/api/v1/timesheets/generate",
            json={"period_start": work_day.isoformat(), "period_end": work_day.isoformat()},
        )
        assert gen_res.status_code in (200, 201), gen_res.text
        ts_id = gen_res.json()["id"]

        sub_res = sub_client.post(f"/api/v1/timesheets/{ts_id}/submit", json={"notes": "Ready"})
        assert sub_res.status_code == 200, sub_res.text
        assert sub_res.json()["status"] == "SUBMITTED"
        ts_record = db.query(Timesheet).filter(Timesheet.id == uuid.UUID(ts_id)).first()
        assert ts_record is not None and ts_record.approver_user_id == ws["vickey"].id

        # Bystander cannot approve
        deny_res = _as_user(db, ws["bystander"], tid).post(f"/api/v1/timesheets/{ts_id}/approve")
        assert deny_res.status_code == 403

        # Vickey CAN approve
        ok_res = _as_user(db, ws["vickey"], tid).post(f"/api/v1/timesheets/{ts_id}/approve")
        assert ok_res.status_code == 200, ok_res.text
        assert ok_res.json()["status"] == "APPROVED"
    finally:
        app.dependency_overrides.clear()
        db.close()
        outer_tx.rollback()
        connection.close()
