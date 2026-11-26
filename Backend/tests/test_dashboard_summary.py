import uuid
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.main import app
from core.database import SessionLocal
from core.dependencies import get_current_tenant_id, get_current_user
from models.issue import Issue, IssueAssignee
from models.master_data import MasterDataOption
from models.project import Project, ProjectMember
from models.role import Role
from models.tenant import Tenant
from models.test_execution import TestExecutionResult, TestRun
from models.test_management import TestCase, TestSuite
from models.user import User
from models.workflow import Workflow, WorkflowApproval, WorkflowState, WorkflowTransition


def _make_client(user: User, tenant_id: uuid.UUID) -> TestClient:
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[get_current_tenant_id] = lambda: tenant_id
    return TestClient(app, raise_server_exceptions=True)


def test_dashboard_summary_role_and_record_scoping():
    db: Session = SessionLocal()
    tenant_id = uuid.uuid4()
    tenant = Tenant(
        id=tenant_id,
        tenant_name=f"Dash Tenant {tenant_id.hex[:6]}",
        slug=f"dash-{tenant_id.hex[:6]}",
        is_active=True,
    )
    db.add(tenant)

    admin_role = Role(
        id=uuid.uuid4(), role_name="Admin", tenant_id=tenant_id,
        permissions={"admin": True}, is_active=True,
    )
    # Developer without analytics:read — still gets dashboard summary for assigned scope!
    dev_role = Role(
        id=uuid.uuid4(), role_name="Developer", tenant_id=tenant_id,
        permissions={"project:read": True, "issue:read": True, "issue:update": True},
        is_active=True,
    )
    db.add_all([admin_role, dev_role])
    db.flush()

    def _mk_user(prefix: str, role_obj: Role) -> User:
        return User(
            id=uuid.uuid4(), tenant_id=tenant_id,
            email=f"{prefix}-{uuid.uuid4().hex[:6]}@dash.test",
            password_hash="x", first_name=prefix.title(), last_name="User",
            role_id=role_obj.id, is_active=True,
        )

    admin_user = _mk_user("admin", admin_role)
    dev_user = _mk_user("dev", dev_role)
    outsider_user = _mk_user("outsider", dev_role)
    db.add_all([admin_user, dev_user, outsider_user])
    db.flush()

    bug_wf = Workflow(
        id=uuid.uuid4(), tenant_id=tenant_id, name="Dash Bug WF",
        entity_type="BUG", is_default=True, is_active=False,
    )
    tc_wf = Workflow(
        id=uuid.uuid4(), tenant_id=tenant_id, name="Dash TC WF",
        entity_type="TEST_CASE", is_default=True, is_active=False,
    )
    run_wf = Workflow(
        id=uuid.uuid4(), tenant_id=tenant_id, name="Dash Run WF",
        entity_type="TEST_RUN", is_default=True, is_active=False,
    )
    db.add_all([bug_wf, tc_wf, run_wf])
    db.flush()

    st_open = WorkflowState(
        id=uuid.uuid4(), workflow_id=bug_wf.id, name="Open",
        state_category="OPEN", is_initial=True, sort_order=1,
    )
    st_closed = WorkflowState(
        id=uuid.uuid4(), workflow_id=bug_wf.id, name="Closed",
        state_category="CLOSED", is_initial=False, is_terminal=True, sort_order=2,
    )
    st_tc = WorkflowState(
        id=uuid.uuid4(), workflow_id=tc_wf.id, name="Draft",
        state_category="OPEN", is_initial=True, sort_order=1,
    )
    st_run = WorkflowState(
        id=uuid.uuid4(), workflow_id=run_wf.id, name="Planned",
        state_category="OPEN", is_initial=True, sort_order=1,
    )
    db.add_all([st_open, st_closed, st_tc, st_run])
    db.flush()
    bug_wf.is_active = True
    tc_wf.is_active = True
    run_wf.is_active = True

    tr_close = WorkflowTransition(
        id=uuid.uuid4(), workflow_id=bug_wf.id,
        from_state_id=st_open.id, to_state_id=st_closed.id,
        name="Close Bug", allowed_roles=[], required_fields=[],
        requires_approval=True, approval_rules={},
    )
    db.add(tr_close)

    issue_type = MasterDataOption(
        id=uuid.uuid4(), tenant_id=tenant_id, category="ISSUE_TYPE",
        code="BUG", display_name="Bug", is_active=True,
    )
    prio_crit = MasterDataOption(
        id=uuid.uuid4(), tenant_id=tenant_id, category="PRIORITY",
        code="CRITICAL", display_name="Critical", is_active=True,
    )
    sev_maj = MasterDataOption(
        id=uuid.uuid4(), tenant_id=tenant_id, category="SEVERITY",
        code="MAJOR", display_name="Major", is_active=True,
    )
    exec_pass = MasterDataOption(
        id=uuid.uuid4(), tenant_id=tenant_id, category="TEST_STATUS",
        code="PASSED", display_name="Passed", is_active=True,
    )
    exec_type = MasterDataOption(
        id=uuid.uuid4(), tenant_id=tenant_id, category="EXECUTION_TYPE",
        code="MANUAL", display_name="Manual", is_active=True,
    )
    db.add_all([issue_type, prio_crit, sev_maj, exec_pass, exec_type])
    db.flush()

    proj_a = Project(
        id=uuid.uuid4(), tenant_id=tenant_id, name="Project A",
        project_name="Project A", project_code="PRJA", slug="prja",
        is_active=True, created_by=admin_user.id,
    )
    proj_b = Project(
        id=uuid.uuid4(), tenant_id=tenant_id, name="Project B",
        project_name="Project B", project_code="PRJB", slug="prjb",
        is_active=True, created_by=admin_user.id,
    )
    db.add_all([proj_a, proj_b])
    db.flush()

    db.add(ProjectMember(
        id=uuid.uuid4(), tenant_id=tenant_id,
        project_id=proj_a.id, user_id=dev_user.id, project_role="Developer", is_active=True,
    ))

    bug_dev = Issue(
        id=uuid.uuid4(), tenant_id=tenant_id, project_id=proj_a.id,
        issue_key="PRJA-1", issue_number=1, issue_category="BUG",
        title="Assigned Dev Bug", issue_type_id=issue_type.id,
        priority_id=prio_crit.id, severity_id=sev_maj.id,
        steps_to_reproduce="1. Reproduce",
        workflow_id=bug_wf.id, current_state_id=st_open.id,
        reporter_id=admin_user.id, assignee_id=dev_user.id,
    )
    bug_private = Issue(
        id=uuid.uuid4(), tenant_id=tenant_id, project_id=proj_a.id,
        issue_key="PRJA-2", issue_number=2, issue_category="BUG",
        title="Unassigned Private Bug", issue_type_id=issue_type.id,
        priority_id=prio_crit.id, severity_id=sev_maj.id,
        steps_to_reproduce="1. Reproduce",
        workflow_id=bug_wf.id, current_state_id=st_closed.id,
        reporter_id=admin_user.id,
    )
    bug_b = Issue(
        id=uuid.uuid4(), tenant_id=tenant_id, project_id=proj_b.id,
        issue_key="PRJB-1", issue_number=1, issue_category="BUG",
        title="Project B Bug", issue_type_id=issue_type.id,
        priority_id=prio_crit.id, severity_id=sev_maj.id,
        steps_to_reproduce="1. Reproduce",
        workflow_id=bug_wf.id, current_state_id=st_open.id,
        reporter_id=admin_user.id,
    )
    db.add_all([bug_dev, bug_private, bug_b])
    db.flush()

    db.add(IssueAssignee(
        id=uuid.uuid4(), tenant_id=tenant_id, issue_id=bug_dev.id, user_id=dev_user.id,
    ))

    # Pending workflow approval awaiting dev_user
    db.add(WorkflowApproval(
        id=uuid.uuid4(), tenant_id=tenant_id, approval_batch_id=uuid.uuid4(),
        issue_id=bug_dev.id, transition_id=tr_close.id, step_order=1,
        rule_type="ANY", approver_user_id=dev_user.id,
        submitter_id=admin_user.id, approval_status="PENDING",
    ))

    suite_a = TestSuite(
        id=uuid.uuid4(), tenant_id=tenant_id, project_id=proj_a.id,
        name="Suite A", is_deleted=False,
    )
    db.add(suite_a)
    db.flush()
    case_a = TestCase(
        id=uuid.uuid4(), tenant_id=tenant_id, project_id=proj_a.id,
        test_suite_id=suite_a.id, case_key="TC-1", case_number=1,
        title="Case 1", workflow_id=tc_wf.id, current_state_id=st_tc.id,
        priority_id=prio_crit.id, execution_type_id=exec_type.id,
        created_by_user_id=admin_user.id, is_active=True, is_deleted=False,
    )
    db.add(case_a)
    db.flush()
    run_a = TestRun(
        id=uuid.uuid4(), tenant_id=tenant_id, project_id=proj_a.id,
        run_key="TR-1", run_number=1, name="Run A",
        workflow_id=run_wf.id, current_state_id=st_run.id, created_by_user_id=admin_user.id,
    )
    db.add(run_a)
    db.flush()
    db.add(TestExecutionResult(
        id=uuid.uuid4(), tenant_id=tenant_id, project_id=proj_a.id,
        test_run_id=run_a.id, test_case_id=case_a.id, attempt_number=1,
        execution_status_id=exec_pass.id, executed_by_user_id=admin_user.id,
    ))
    db.commit()

    for u in (admin_user, dev_user, outsider_user):
        db.refresh(u)
        _ = u.role

    try:
        # 1. Admin sees full workspace metrics
        admin_client = _make_client(admin_user, tenant_id)
        r_admin = admin_client.get("/api/v1/dashboard/summary?days=30")
        assert r_admin.status_code == 200, r_admin.text
        d_admin = r_admin.json()
        assert d_admin["kpis"]["active_projects"] == 2
        assert d_admin["kpis"]["total_issues"] == 3
        assert d_admin["kpis"]["open_issues"] == 2
        assert d_admin["kpis"]["closed_issues"] == 1
        assert d_admin["kpis"]["test_pass_rate"] == 100.0
        assert len(d_admin["issue_trend"]) == 6
        assert len(d_admin["recent_test_runs"]) == 1

        # 2. Developer (no analytics:read) sees assigned project & assigned bug + pending approval
        dev_client = _make_client(dev_user, tenant_id)
        r_dev = dev_client.get("/api/v1/dashboard/summary?days=7")
        assert r_dev.status_code == 200, r_dev.text
        d_dev = r_dev.json()
        assert d_dev["kpis"]["active_projects"] == 1
        assert d_dev["kpis"]["total_issues"] == 1
        assert d_dev["kpis"]["critical_high_open"] == 1
        assert d_dev["kpis"]["pending_workflow_approvals"] == 1
        assert [i["id"] for i in d_dev["my_assigned_issues"]] == [str(bug_dev.id)]
        assert len(d_dev["issue_trend"]) == 7
        assert dev_client.get(f"/api/v1/dashboard/summary?project_id={proj_b.id}").status_code == 403

        # 3. Outsider sees 0 projects, 0 issues, empty queues, and 403 on unassigned project_id
        out_client = _make_client(outsider_user, tenant_id)
        r_out = out_client.get("/api/v1/dashboard/summary")
        assert r_out.status_code == 200
        d_out = r_out.json()
        assert d_out["kpis"]["active_projects"] == 0
        assert d_out["kpis"]["total_issues"] == 0
        assert d_out["my_assigned_issues"] == []
        assert d_out["project_health"] == []
        assert out_client.get(f"/api/v1/dashboard/summary?project_id={proj_a.id}").status_code == 403
    finally:
        app.dependency_overrides.clear()
        db.rollback()
        db.query(WorkflowApproval).filter(WorkflowApproval.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(TestExecutionResult).filter(TestExecutionResult.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(TestRun).filter(TestRun.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(TestCase).filter(TestCase.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(TestSuite).filter(TestSuite.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(IssueAssignee).filter(IssueAssignee.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(Issue).filter(Issue.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(ProjectMember).filter(ProjectMember.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(Project).filter(Project.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(Workflow).filter(Workflow.tenant_id == tenant_id).update({"is_active": False}, synchronize_session=False)
        db.flush()
        db.query(WorkflowTransition).filter(WorkflowTransition.workflow_id == bug_wf.id).delete(synchronize_session=False)
        db.query(WorkflowState).filter(
            WorkflowState.workflow_id.in_([bug_wf.id, tc_wf.id, run_wf.id])
        ).delete(synchronize_session=False)
        db.query(Workflow).filter(Workflow.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(MasterDataOption).filter(MasterDataOption.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(User).filter(User.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(Role).filter(Role.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(Tenant).filter(Tenant.id == tenant_id).delete(synchronize_session=False)
        db.commit()
        db.close()
