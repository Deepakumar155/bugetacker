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
from models.project import Project, ProjectMember
from models.issue import Issue, IssueAssignee, IssueComment, IssueHistory
from models.workflow import Workflow, WorkflowState, WorkflowTransition
from models.master_data import MasterDataOption
from models.approval_config import ApprovalConfig
from models.team import Team, TeamMember
from models.time_log import TimeLog, Timesheet
from models.test_execution import TestRun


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
        assert len(groups) == 11
        total_permissions = sum(len(g["permissions"]) for g in groups)
        assert total_permissions == 49
        categories = [g["category"] for g in groups]
        assert "Projects & Planning" in categories
        assert "Issues & Bugs" in categories
        assert "Timesheets & Time Logs" in categories
        assert "Teams & Squads" in categories
        assert "Approval Rules" in categories
        assert "Analytics & Insights" in categories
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


def test_rbac_enforcement_across_roles():
    db: Session = SessionLocal()
    tenant_id = uuid.uuid4()
    tenant = Tenant(
        id=tenant_id,
        tenant_name=f"RBAC Tenant {tenant_id.hex[:6]}",
        slug=f"rbac-{tenant_id.hex[:6]}",
        max_admins=1,
        max_employees=10,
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
    pm_role = Role(
        id=uuid.uuid4(),
        role_name="Project Manager",
        tenant_id=tenant_id,
        permissions={
            "project:read": True,
            "project:create": True,
            "project:update": True,
            "project:delete": True,
            "project:manage": True,
        },
        is_active=True,
    )
    employee_role = Role(
        id=uuid.uuid4(),
        role_name="Employee",
        tenant_id=tenant_id,
        permissions={
            "project:read": True,
            "issue:read": True,
            "issue:update": True,
            "issue:comment": True,
        },
        is_active=True,
    )
    tester_role = Role(
        id=uuid.uuid4(),
        role_name="Tester",
        tenant_id=tenant_id,
        permissions={
            "project:read": True,
            "issue:read": True,
            "issue:create": True,
            "issue:update": True,
            "issue:transition": True,
            "issue:comment": True,
            "test_case:read": True,
            "test_case:create": True,
            "test_runs:read": True,
            "test_runs:create": True,
            "test_runs:execute": True,
        },
        is_active=True,
    )
    wf_role = Role(
        id=uuid.uuid4(),
        role_name="Workflow Manager",
        tenant_id=tenant_id,
        permissions={
            "workflow:read": True,
            "workflow:manage": True,
        },
        is_active=True,
    )
    approval_role = Role(
        id=uuid.uuid4(),
        role_name="Approval Manager",
        tenant_id=tenant_id,
        permissions={
            "approval:read": True,
            "approval:manage": True,
        },
        is_active=True,
    )
    team_role = Role(
        id=uuid.uuid4(),
        role_name="Team Manager",
        tenant_id=tenant_id,
        permissions={
            "team:read": True,
            "team:create": True,
            "team:update": True,
            "team:delete": True,
            "team:manage": True,
        },
        is_active=True,
    )
    analytics_role = Role(
        id=uuid.uuid4(),
        role_name="Analytics Viewer",
        tenant_id=tenant_id,
        permissions={
            "analytics:read": True,
        },
        is_active=True,
    )
    ts_worker_role = Role(
        id=uuid.uuid4(),
        role_name="Timesheet Worker",
        tenant_id=tenant_id,
        permissions={
            "timesheet:read": True,
            "timesheet:write": True,
        },
        is_active=True,
    )
    ts_approver_role = Role(
        id=uuid.uuid4(),
        role_name="Timesheet Approver",
        tenant_id=tenant_id,
        permissions={
            "timesheet:read": True,
            "timesheet:approve": True,
        },
        is_active=True,
    )
    minimal_role = Role(
        id=uuid.uuid4(),
        role_name="Minimal Viewer",
        tenant_id=tenant_id,
        permissions={},
        is_active=True,
    )
    db.add_all([
        admin_role,
        pm_role,
        employee_role,
        tester_role,
        wf_role,
        approval_role,
        team_role,
        analytics_role,
        ts_worker_role,
        ts_approver_role,
        minimal_role,
    ])
    db.flush()

    def _make_user(prefix: str, role: Role) -> User:
        u = User(
            id=uuid.uuid4(),
            email=f"{prefix}@{tenant.slug}.com",
            first_name=prefix.title(),
            last_name="User",
            password_hash="testpass",
            tenant_id=tenant_id,
            role_id=role.id,
            is_active=True,
        )
        db.add(u)
        return u

    admin_user = _make_user("admin", admin_role)
    pm_user = _make_user("pm", pm_role)
    emp_user = _make_user("emp", employee_role)
    tester_user = _make_user("tester", tester_role)
    wf_user = _make_user("wf", wf_role)
    approval_user = _make_user("approval", approval_role)
    team_user = _make_user("team", team_role)
    analytics_user = _make_user("analytics", analytics_role)
    ts_worker_user = _make_user("tsworker", ts_worker_role)
    ts_approver_user = _make_user("tsapprover", ts_approver_role)
    minimal_user = _make_user("minimal", minimal_role)

    wf = Workflow(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        entity_type="ISSUE",
        name="RBAC Issue Workflow",
        is_default=True,
        is_active=True,
    )
    db.add(wf)
    db.flush()
    open_state = WorkflowState(
        id=uuid.uuid4(),
        workflow_id=wf.id,
        name="Open",
        state_category="OPEN",
        is_initial=True,
        is_terminal=False,
        sort_order=1,
    )
    db.add(open_state)

    issue_type = MasterDataOption(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        category="ISSUE_TYPE",
        code="BUG",
        display_name="Bug",
        is_active=True,
    )
    priority = MasterDataOption(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        category="PRIORITY",
        code="HIGH",
        display_name="High",
        is_active=True,
    )
    db.add_all([issue_type, priority])

    project = Project(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        name="RBAC Project",
        project_name="RBAC Project",
        project_code="RBAC",
        slug="rbac",
        is_active=True,
        created_by=admin_user.id,
    )
    db.add(project)
    db.flush()

    issue = Issue(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        project_id=project.id,
        issue_key="RBAC-1",
        issue_number=1,
        issue_category="ISSUE",
        title="RBAC Test Issue",
        issue_type_id=issue_type.id,
        priority_id=priority.id,
        workflow_id=wf.id,
        current_state_id=open_state.id,
        reporter_id=admin_user.id,
    )
    db.add(issue)
    db.add_all([
        ProjectMember(id=uuid.uuid4(), tenant_id=tenant_id, project_id=project.id, user_id=emp_user.id, project_role="Member", is_active=True),
        ProjectMember(id=uuid.uuid4(), tenant_id=tenant_id, project_id=project.id, user_id=ts_worker_user.id, project_role="Member", is_active=True),
        IssueAssignee(id=uuid.uuid4(), tenant_id=tenant_id, issue_id=issue.id, user_id=emp_user.id),
        IssueAssignee(id=uuid.uuid4(), tenant_id=tenant_id, issue_id=issue.id, user_id=ts_worker_user.id),
    ])
    db.commit()

    # Load relationship eagerly on all user objects
    for u in (
        admin_user,
        pm_user,
        emp_user,
        tester_user,
        wf_user,
        approval_user,
        team_user,
        analytics_user,
        ts_worker_user,
        ts_approver_user,
        minimal_user,
    ):
        db.refresh(u)
        _ = u.role

    try:
        # 1. Project Manager checks
        pm_client = _make_client(pm_user, tenant_id)
        assert pm_client.get("/api/v1/projects").status_code == 200
        create_proj = pm_client.post(
            "/api/v1/projects",
            json={"name": "PM Deletable Project", "key": "PMDEL"},
        )
        assert create_proj.status_code == 201, create_proj.text
        created_proj_id = create_proj.json()["id"]
        assert pm_client.delete(f"/api/v1/projects/{created_proj_id}").status_code == 204
        assert pm_client.get("/api/v1/issues").status_code == 403
        assert pm_client.get("/api/v1/test-cases").status_code == 403
        assert pm_client.get("/api/v1/test-runs").status_code == 403
        assert pm_client.get("/api/v1/roles").status_code == 403
        assert pm_client.get("/api/v1/users").status_code == 403
        assert pm_client.get("/api/v1/tenant/usage").status_code == 403
        assert pm_client.get("/api/v1/approval-configs").status_code == 403
        assert pm_client.post("/api/v1/teams", json={"name": "PM Team"}).status_code == 403

        # 2. Employee checks
        emp_client = _make_client(emp_user, tenant_id)
        assert emp_client.get("/api/v1/projects").status_code == 200
        assert emp_client.get("/api/v1/issues").status_code == 200
        comment_res = emp_client.post(
            f"/api/v1/issues/{issue.id}/comments",
            json={"comment_body": "Employee comment", "is_internal": False},
        )
        assert comment_res.status_code == 201, comment_res.text
        assert emp_client.post("/api/v1/projects", json={"name": "X", "key": "EMPX"}).status_code == 403
        assert emp_client.delete(f"/api/v1/projects/{project.id}").status_code == 403
        assert emp_client.post(
            "/api/v1/issues",
            json={
                "title": "Blocked",
                "issue_category": "ISSUE",
                "issue_type_id": str(issue_type.id),
                "priority_id": str(priority.id),
                "project_id": str(project.id),
            },
        ).status_code == 403
        assert emp_client.delete(f"/api/v1/issues/{issue.id}").status_code == 403
        assert emp_client.post(
            f"/api/v1/issues/{issue.id}/transitions",
            json={"transition_id": str(uuid.uuid4())},
        ).status_code == 403
        assert emp_client.get("/api/v1/test-cases").status_code == 403
        assert emp_client.get("/api/v1/roles").status_code == 403
        assert emp_client.get("/api/v1/users").status_code == 403

        # 3. Tester checks
        tester_client = _make_client(tester_user, tenant_id)
        assert tester_client.get("/api/v1/projects").status_code == 200
        assert tester_client.get("/api/v1/issues").status_code == 200
        assert tester_client.get("/api/v1/test-cases").status_code == 200
        assert tester_client.get("/api/v1/test-runs").status_code == 200
        assert tester_client.post("/api/v1/projects", json={"name": "Y", "key": "TSTY"}).status_code == 403
        assert tester_client.get("/api/v1/roles").status_code == 403
        assert tester_client.get("/api/v1/approval-configs").status_code == 403
        assert tester_client.post("/api/v1/teams", json={"name": "QA Team"}).status_code == 403

        # 4. Workflow Manager checks (workflows only — not approval rules)
        wf_client = _make_client(wf_user, tenant_id)
        assert wf_client.get("/api/v1/workflows").status_code == 200
        assert wf_client.get("/api/v1/roles").status_code == 200
        assert wf_client.get("/api/v1/approval-configs").status_code == 403
        assert wf_client.post(
            "/api/v1/approval-configs",
            json={
                "entity_type": "ISSUE",
                "event_name": "close",
                "approver_role_ids": [str(admin_role.id)],
            },
        ).status_code == 403
        assert wf_client.get("/api/v1/issues").status_code == 403
        assert wf_client.post(
            "/api/v1/roles",
            json={"role_name": "Unauthorized Role", "permissions": {}},
        ).status_code == 403

        # 4b. Approval Manager checks
        approval_client = _make_client(approval_user, tenant_id)
        assert approval_client.get("/api/v1/approval-configs").status_code == 200
        assert approval_client.get("/api/v1/roles").status_code == 200
        created_cfg = approval_client.post(
            "/api/v1/approval-configs",
            json={
                "entity_type": "ISSUE",
                "event_name": "close",
                "approver_role_ids": [str(admin_role.id)],
            },
        )
        assert created_cfg.status_code == 201, created_cfg.text
        cfg_id = created_cfg.json()["id"]
        assert approval_client.delete(f"/api/v1/approval-configs/{cfg_id}").status_code == 204
        assert approval_client.get("/api/v1/workflows").status_code == 403
        assert approval_client.get("/api/v1/teams").status_code == 403

        # 4c. Team Manager checks
        team_client = _make_client(team_user, tenant_id)
        assert team_client.get("/api/v1/teams").status_code == 200
        assert team_client.get("/api/v1/users").status_code == 200
        created_team = team_client.post(
            "/api/v1/teams",
            json={"name": "Managed Squad", "description": "Created by team:create"},
        )
        assert created_team.status_code == 201, created_team.text
        tid = created_team.json()["id"]
        assert team_client.put(f"/api/v1/teams/{tid}", json={"name": "Updated Squad"}).status_code == 200
        assert team_client.delete(f"/api/v1/teams/{tid}").status_code == 204
        assert team_client.get("/api/v1/projects").status_code == 403
        assert team_client.get("/api/v1/approval-configs").status_code == 403

        # 4d. Analytics Viewer checks
        analytics_client = _make_client(analytics_user, tenant_id)
        assert analytics_client.get("/api/v1/analytics/overview").status_code == 200
        assert analytics_client.get("/api/v1/projects").status_code == 200
        assert analytics_client.get("/api/v1/issues").status_code == 403
        assert analytics_client.get("/api/v1/teams").status_code == 403
        assert analytics_client.get("/api/v1/time-logs").status_code == 403

        # 4e. Timesheet Worker & Timesheet Approver checks
        worker_client = _make_client(ts_worker_user, tenant_id)
        assert worker_client.get("/api/v1/time-logs").status_code == 200
        assert worker_client.get("/api/v1/time-logs/summary").status_code == 200
        assert worker_client.get("/api/v1/timesheets").status_code == 200
        assert worker_client.get("/api/v1/issues").status_code == 200
        created_log = worker_client.post(
            "/api/v1/time-logs",
            json={"issue_id": str(issue.id), "hours": 1.5, "activity_type": "Testing"},
        )
        assert created_log.status_code == 201, created_log.text
        assert worker_client.get("/api/v1/timesheets/pending-approvals").status_code == 403
        assert worker_client.get("/api/v1/users").status_code == 403

        approver_client = _make_client(ts_approver_user, tenant_id)
        assert approver_client.get("/api/v1/timesheets/pending-approvals").status_code == 200
        assert approver_client.get("/api/v1/time-logs").status_code == 200
        assert approver_client.get("/api/v1/time-logs/summary").status_code == 200
        assert approver_client.get("/api/v1/timesheets").status_code == 200
        assert approver_client.get("/api/v1/users").status_code == 200
        assert approver_client.post(
            "/api/v1/time-logs",
            json={"issue_id": str(issue.id), "hours": 1.0, "activity_type": "Code Review"},
        ).status_code == 403

        # 5. Minimal Viewer checks
        min_client = _make_client(minimal_user, tenant_id)
        assert min_client.get("/api/v1/projects").status_code == 403
        assert min_client.get("/api/v1/issues").status_code == 403
        assert min_client.get("/api/v1/roles").status_code == 403
        assert min_client.get("/api/v1/users").status_code == 403
        assert min_client.get("/api/v1/tenant/usage").status_code == 403
        assert min_client.get("/api/v1/approval-configs").status_code == 403
        assert min_client.get("/api/v1/analytics/overview").status_code == 403
        assert min_client.get("/api/v1/teams").status_code == 403
        assert min_client.get("/api/v1/time-logs").status_code == 403
        assert min_client.get("/api/v1/timesheets").status_code == 403
        assert min_client.get("/api/v1/timesheets/pending-approvals").status_code == 403

        # 6. Admin role promotion quota & reserved role name protections
        admin_client = _make_client(admin_user, tenant_id)
        quota_res = admin_client.put(
            f"/api/v1/roles/users/{emp_user.id}/role",
            json={"role_id": str(admin_role.id)},
        )
        assert quota_res.status_code == 400
        assert "admin limit reached" in quota_res.json()["detail"].lower()

        reserved_res = admin_client.put(
            f"/api/v1/roles/{pm_role.id}",
            json={"role_name": "Admin"},
        )
        assert reserved_res.status_code == 400

    finally:
        app.dependency_overrides.clear()
        db.rollback()
        db.query(TimeLog).filter(TimeLog.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(Timesheet).filter(Timesheet.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(IssueComment).filter(IssueComment.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(IssueHistory).filter(IssueHistory.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(IssueAssignee).filter(IssueAssignee.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(Issue).filter(Issue.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(ApprovalConfig).filter(ApprovalConfig.tenant_id == tenant_id).delete(synchronize_session=False)
        team_ids = [t.id for t in db.query(Team.id).filter(Team.tenant_id == tenant_id).all()]
        if team_ids:
            db.query(TeamMember).filter(TeamMember.team_id.in_(team_ids)).delete(synchronize_session=False)
        db.query(Team).filter(Team.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(ProjectMember).filter(ProjectMember.project_id == project.id).delete(synchronize_session=False)
        db.query(Project).filter(Project.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(Workflow).filter(Workflow.tenant_id == tenant_id).update({"is_active": False}, synchronize_session=False)
        db.flush()
        db.query(WorkflowState).filter(WorkflowState.workflow_id == wf.id).delete(synchronize_session=False)
        db.query(Workflow).filter(Workflow.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(MasterDataOption).filter(MasterDataOption.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(User).filter(User.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(Role).filter(Role.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(Tenant).filter(Tenant.id == tenant_id).delete(synchronize_session=False)
        db.commit()
        db.close()


def test_rbac_granular_permissions_and_workflow_allowed_roles():
    db: Session = SessionLocal()
    tenant_id = uuid.uuid4()
    tenant = Tenant(
        id=tenant_id,
        tenant_name=f"RBAC Granular {tenant_id.hex[:6]}",
        slug=f"rbac-g-{tenant_id.hex[:6]}",
        is_active=True,
    )
    db.add(tenant)

    tc_create_role = Role(
        id=uuid.uuid4(),
        role_name="Case Creator",
        tenant_id=tenant_id,
        permissions={"test_case:create": True},
        is_active=True,
    )
    run_exec_role = Role(
        id=uuid.uuid4(),
        role_name="Run Executor",
        tenant_id=tenant_id,
        permissions={"test_runs:execute": True},
        is_active=True,
    )
    run_upd_role = Role(
        id=uuid.uuid4(),
        role_name="Run Maintainer",
        tenant_id=tenant_id,
        permissions={"test_runs:update": True},
        is_active=True,
    )
    notif_role = Role(
        id=uuid.uuid4(),
        role_name="Notification Admin",
        tenant_id=tenant_id,
        permissions={"notification_rules:manage": True},
        is_active=True,
    )
    approval_role = Role(
        id=uuid.uuid4(),
        role_name="Approval Coord",
        tenant_id=tenant_id,
        permissions={"approval:manage": True},
        is_active=True,
    )
    inactive_role = Role(
        id=uuid.uuid4(),
        role_name="Disabled Role",
        tenant_id=tenant_id,
        permissions={"admin": True, "issue:read": True, "project:read": True},
        is_active=False,
    )
    dev_role = Role(
        id=uuid.uuid4(),
        role_name="Developer",
        tenant_id=tenant_id,
        permissions={"issue:read": True, "issue:transition": True},
        is_active=True,
    )
    qa_role = Role(
        id=uuid.uuid4(),
        role_name="QA Specialist",
        tenant_id=tenant_id,
        permissions={"issue:read": True, "issue:transition": True},
        is_active=True,
    )
    named_admin_role = Role(
        id=uuid.uuid4(),
        role_name="Tenant Admin",
        tenant_id=tenant_id,
        permissions={},
        is_active=True,
    )
    db.add_all([
        tc_create_role,
        run_exec_role,
        run_upd_role,
        notif_role,
        approval_role,
        inactive_role,
        dev_role,
        qa_role,
        named_admin_role,
    ])
    db.flush()

    def _mk_user(prefix: str, role: Role) -> User:
        return User(
            id=uuid.uuid4(),
            email=f"{prefix}-{tenant_id.hex[:5]}@example.com",
            first_name=prefix.title(),
            last_name="User",
            password_hash="hashed",
            tenant_id=tenant_id,
            role_id=role.id,
            is_active=True,
        )

    tc_user = _mk_user("tc", tc_create_role)
    exec_user = _mk_user("exec", run_exec_role)
    upd_user = _mk_user("upd", run_upd_role)
    notif_user = _mk_user("notif", notif_role)
    app_user = _mk_user("app", approval_role)
    inactive_user = _mk_user("inact", inactive_role)
    dev_user = _mk_user("dev", dev_role)
    qa_user = _mk_user("qa", qa_role)
    named_admin_user = _mk_user("tadmin", named_admin_role)
    db.add_all([
        tc_user,
        exec_user,
        upd_user,
        notif_user,
        app_user,
        inactive_user,
        dev_user,
        qa_user,
        named_admin_user,
    ])
    db.flush()

    issue_wf = Workflow(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        name="RBAC Transition Workflow",
        entity_type="ISSUE",
        is_default=True,
        is_active=False,
    )
    run_wf = Workflow(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        name="RBAC Run Workflow",
        entity_type="TEST_RUN",
        is_default=True,
        is_active=False,
    )
    db.add_all([issue_wf, run_wf])
    db.flush()

    st_open = WorkflowState(
        id=uuid.uuid4(),
        workflow_id=issue_wf.id,
        name="Open",
        state_category="OPEN",
        is_initial=True,
        sort_order=1,
    )
    st_qa = WorkflowState(
        id=uuid.uuid4(),
        workflow_id=issue_wf.id,
        name="QA Verified",
        state_category="UNDER_REVIEW",
        is_initial=False,
        sort_order=2,
    )
    st_run_planned = WorkflowState(
        id=uuid.uuid4(),
        workflow_id=run_wf.id,
        name="Planned",
        state_category="OPEN",
        is_initial=True,
        sort_order=1,
    )
    db.add_all([st_open, st_qa, st_run_planned])
    db.flush()

    issue_wf.is_active = True
    run_wf.is_active = True

    tr_qa_only = WorkflowTransition(
        id=uuid.uuid4(),
        workflow_id=issue_wf.id,
        from_state_id=st_open.id,
        to_state_id=st_qa.id,
        name="Verify QA",
        allowed_roles=["qa specialist"],
        required_fields=[],
        requires_approval=False,
        approval_rules={},
    )
    db.add(tr_qa_only)

    issue_type = MasterDataOption(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        category="ISSUE_TYPE",
        code="TASK",
        display_name="Task",
        is_active=True,
    )
    priority = MasterDataOption(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        category="PRIORITY",
        code="MEDIUM",
        display_name="Medium",
        is_active=True,
    )
    db.add_all([issue_type, priority])
    db.flush()

    project = Project(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        name="Granular RBAC Project",
        project_name="Granular RBAC Project",
        project_code="GRBAC",
        slug="grbac",
        is_active=True,
        created_by=qa_user.id,
    )
    db.add(project)
    db.flush()

    issue = Issue(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        project_id=project.id,
        issue_key="GRBAC-1",
        issue_number=1,
        issue_category="ISSUE",
        title="Allowed Roles Verification Issue",
        issue_type_id=issue_type.id,
        priority_id=priority.id,
        workflow_id=issue_wf.id,
        current_state_id=st_open.id,
        reporter_id=qa_user.id,
    )
    test_run = TestRun(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        project_id=project.id,
        run_key="TR-1",
        run_number=1,
        name="Granular RBAC Run",
        workflow_id=run_wf.id,
        current_state_id=st_run_planned.id,
        created_by_user_id=exec_user.id,
    )
    db.add_all([issue, test_run])
    db.add_all([
        ProjectMember(id=uuid.uuid4(), tenant_id=tenant_id, project_id=project.id, user_id=exec_user.id, project_role="Member", is_active=True),
        ProjectMember(id=uuid.uuid4(), tenant_id=tenant_id, project_id=project.id, user_id=dev_user.id, project_role="Member", is_active=True),
        IssueAssignee(id=uuid.uuid4(), tenant_id=tenant_id, issue_id=issue.id, user_id=dev_user.id),
    ])
    db.commit()

    for u in (
        tc_user,
        exec_user,
        upd_user,
        notif_user,
        app_user,
        inactive_user,
        dev_user,
        qa_user,
        named_admin_user,
    ):
        db.refresh(u)
        _ = u.role

    try:
        # 1. test_case:create without test_case:read can view test cases, suites, and attachments
        tc_client = _make_client(tc_user, tenant_id)
        assert tc_client.get("/api/v1/test-cases").status_code == 200
        assert tc_client.get("/api/v1/test-suites").status_code == 200
        assert tc_client.get("/api/v1/attachments").status_code == 200

        # 2. test_runs:execute without test_runs:read can read test runs & summaries
        exec_client = _make_client(exec_user, tenant_id)
        assert exec_client.get("/api/v1/test-runs").status_code == 200
        assert exec_client.get(f"/api/v1/test-runs/{test_run.id}").status_code == 200
        assert exec_client.get(f"/api/v1/test-runs/{test_run.id}/summary").status_code == 200

        # 2b. test_runs:update without test_runs:execute can read test runs but gets 403 on POST results
        upd_client = _make_client(upd_user, tenant_id)
        assert upd_client.get("/api/v1/test-runs").status_code == 200
        assert upd_client.post(
            f"/api/v1/test-runs/{test_run.id}/results",
            json={"test_case_id": str(uuid.uuid4()), "status": "PASSED"},
        ).status_code == 403

        # 3. approval:manage can list users; notification_rules:manage can list roles & projects
        app_client = _make_client(app_user, tenant_id)
        assert app_client.get("/api/v1/users").status_code == 200

        notif_client = _make_client(notif_user, tenant_id)
        assert notif_client.get("/api/v1/roles").status_code == 200
        assert notif_client.get("/api/v1/projects").status_code == 200

        # 4. Inactive role returns empty permissions on /auth/me and 403 on protected endpoints
        inactive_client = _make_client(inactive_user, tenant_id)
        me_resp = inactive_client.get("/api/v1/auth/me")
        assert me_resp.status_code == 200
        assert me_resp.json()["permissions"] == {}
        inact_issues = inactive_client.get("/api/v1/issues")
        assert inact_issues.status_code == 403
        assert "Permission denied" in inact_issues.json()["detail"]
        assert "['" not in inact_issues.json()["detail"]
        assert inactive_client.get("/api/v1/projects").status_code == 403
        assert inactive_client.get("/api/v1/projects/meta/options").status_code == 403
        assert inactive_client.get("/api/v1/workflows/approvals").status_code == 403

        # 4b. Timesheet approval config allows designated role on pending-approvals without timesheet:approve
        ts_cfg = ApprovalConfig(
            tenant_id=tenant_id,
            entity_type="TIMESHEET",
            event_name="submit",
            approver_role_ids=[str(dev_role.id)],
            is_active=True,
        )
        db.add(ts_cfg)
        db.commit()
        dev_client_ts = _make_client(dev_user, tenant_id)
        assert dev_client_ts.get("/api/v1/timesheets/pending-approvals").status_code == 200
        tc_client_ts = _make_client(tc_user, tenant_id)
        assert tc_client_ts.get("/api/v1/timesheets/pending-approvals").status_code == 403

        # 5. Workflow transition allowed_roles & is_allowed flag
        # 5a. Developer sees is_allowed == False and gets 403 on transition
        dev_client = _make_client(dev_user, tenant_id)
        issue_valid_dev = dev_client.get(f"/api/v1/issues/{issue.id}/transitions/valid")
        assert issue_valid_dev.status_code == 200
        assert issue_valid_dev.json()[0]["is_allowed"] is False

        wf_valid_dev = dev_client.get(
            f"/api/v1/workflows/{issue_wf.id}/transitions/valid",
            params={"from_state_id": str(st_open.id)},
        )
        assert wf_valid_dev.status_code == 200
        assert wf_valid_dev.json()[0]["is_allowed"] is False

        assert dev_client.post(
            f"/api/v1/issues/{issue.id}/transitions",
            json={"transition_id": str(tr_qa_only.id)},
        ).status_code == 403

        # 5b. QA Specialist matches "qa specialist" case-insensitively and succeeds
        qa_client = _make_client(qa_user, tenant_id)
        issue_valid_qa = qa_client.get(f"/api/v1/issues/{issue.id}/transitions/valid")
        assert issue_valid_qa.status_code == 200
        assert issue_valid_qa.json()[0]["is_allowed"] is True

        wf_valid_qa = qa_client.get(
            f"/api/v1/workflows/{issue_wf.id}/transitions/valid",
            params={"from_state_id": str(st_open.id)},
        )
        assert wf_valid_qa.status_code == 200
        assert wf_valid_qa.json()[0]["is_allowed"] is True

        trans_res = qa_client.post(
            f"/api/v1/issues/{issue.id}/transitions",
            json={"transition_id": str(tr_qa_only.id)},
        )
        assert trans_res.status_code == 200, trans_res.text

        # Reset issue back to Open so Tenant Admin can also execute the restricted transition
        db.query(Issue).filter(Issue.id == issue.id).update(
            {"current_state_id": st_open.id}, synchronize_session=False
        )
        db.commit()

        # 5c. Tenant Admin role (permissions={}, matched by TENANT_ADMIN_ROLE_NAMES) sees is_allowed == True & succeeds
        named_admin_client = _make_client(named_admin_user, tenant_id)
        issue_valid_admin = named_admin_client.get(f"/api/v1/issues/{issue.id}/transitions/valid")
        assert issue_valid_admin.status_code == 200
        assert issue_valid_admin.json()[0]["is_allowed"] is True
        assert named_admin_client.post(
            f"/api/v1/issues/{issue.id}/transitions",
            json={"transition_id": str(tr_qa_only.id)},
        ).status_code == 200

    finally:
        app.dependency_overrides.clear()
        db.rollback()
        db.query(IssueComment).filter(IssueComment.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(IssueHistory).filter(IssueHistory.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(IssueAssignee).filter(IssueAssignee.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(Issue).filter(Issue.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(ApprovalConfig).filter(ApprovalConfig.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(TestRun).filter(TestRun.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(ProjectMember).filter(ProjectMember.project_id == project.id).delete(synchronize_session=False)
        db.query(Project).filter(Project.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(Workflow).filter(Workflow.tenant_id == tenant_id).update(
            {"is_active": False}, synchronize_session=False
        )
        db.flush()
        db.query(WorkflowTransition).filter(WorkflowTransition.workflow_id == issue_wf.id).delete(synchronize_session=False)
        db.query(WorkflowState).filter(
            WorkflowState.workflow_id.in_([issue_wf.id, run_wf.id])
        ).delete(synchronize_session=False)
        db.query(Workflow).filter(Workflow.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(MasterDataOption).filter(MasterDataOption.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(User).filter(User.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(Role).filter(Role.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(Tenant).filter(Tenant.id == tenant_id).delete(synchronize_session=False)
        db.commit()
        db.close()
