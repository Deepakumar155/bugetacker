import uuid
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.main import app
from core.database import SessionLocal
from core.dependencies import get_current_tenant_id, get_current_user
from models.issue import Issue, IssueAssignee, IssueComment, IssueHistory, IssueTeam
from models.master_data import MasterDataOption
from models.project import Project, ProjectMember, ProjectTeam
from models.role import Role
from models.team import Team, TeamMember
from models.tenant import Tenant
from models.test_execution import TestExecutionResult, TestRun
from models.test_management import TestCase, TestSuite
from models.user import User
from models.workflow import Workflow, WorkflowState


def _make_client(user: User, tenant_id: uuid.UUID) -> TestClient:
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[get_current_tenant_id] = lambda: tenant_id
    return TestClient(app, raise_server_exceptions=True)


def test_record_level_access_scoping():
    db: Session = SessionLocal()
    tenant_id = uuid.uuid4()
    tenant = Tenant(
        id=tenant_id,
        tenant_name=f"Scope Tenant {tenant_id.hex[:6]}",
        slug=f"scope-{tenant_id.hex[:6]}",
        is_active=True,
    )
    db.add(tenant)

    admin_role = Role(
        id=uuid.uuid4(),
        role_name="Workspace Admin",
        tenant_id=tenant_id,
        permissions={"admin": True},
        is_active=True,
    )
    member_role = Role(
        id=uuid.uuid4(),
        role_name="Scoped Member",
        tenant_id=tenant_id,
        permissions={
            "project:read": True,
            "issue:read": True,
            "issue:create": True,
            "issue:update": True,
            "issue:comment": True,
            "test_case:read": True,
            "test_case:create": True,
            "test_runs:read": True,
            "test_runs:execute": True,
            "analytics:read": True,
        },
        is_active=True,
    )
    db.add_all([admin_role, member_role])
    db.flush()

    def _mk_user(prefix: str, role_obj: Role) -> User:
        return User(
            id=uuid.uuid4(),
            tenant_id=tenant_id,
            email=f"{prefix}-{uuid.uuid4().hex[:6]}@scope.test",
            password_hash="x",
            first_name=prefix.title(),
            last_name="User",
            role_id=role_obj.id,
            is_active=True,
        )

    admin_user = _mk_user("admin", admin_role)
    owner_user = _mk_user("owner", member_role)
    reporter_user = _mk_user("reporter", member_role)
    dev_user = _mk_user("dev", member_role)
    team_user = _mk_user("team", member_role)
    proj_member_user = _mk_user("projmem", member_role)
    outsider_user = _mk_user("outsider", member_role)
    all_users = [
        admin_user,
        owner_user,
        reporter_user,
        dev_user,
        team_user,
        proj_member_user,
        outsider_user,
    ]
    db.add_all(all_users)
    db.flush()

    issue_wf = Workflow(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        name="Scope Bug WF",
        entity_type="BUG",
        is_default=True,
        is_active=False,
    )
    tc_wf = Workflow(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        name="Scope TC WF",
        entity_type="TEST_CASE",
        is_default=True,
        is_active=False,
    )
    run_wf = Workflow(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        name="Scope Run WF",
        entity_type="TEST_RUN",
        is_default=True,
        is_active=False,
    )
    db.add_all([issue_wf, tc_wf, run_wf])
    db.flush()

    st_issue = WorkflowState(
        id=uuid.uuid4(), workflow_id=issue_wf.id, name="Open",
        state_category="OPEN", is_initial=True, sort_order=1,
    )
    st_tc = WorkflowState(
        id=uuid.uuid4(), workflow_id=tc_wf.id, name="Draft",
        state_category="OPEN", is_initial=True, sort_order=1,
    )
    st_run = WorkflowState(
        id=uuid.uuid4(), workflow_id=run_wf.id, name="Planned",
        state_category="OPEN", is_initial=True, sort_order=1,
    )
    db.add_all([st_issue, st_tc, st_run])
    db.flush()
    issue_wf.is_active = True
    tc_wf.is_active = True
    run_wf.is_active = True

    issue_type = MasterDataOption(
        id=uuid.uuid4(), tenant_id=tenant_id, category="ISSUE_TYPE",
        code="BUG", display_name="Bug", is_active=True,
    )
    priority = MasterDataOption(
        id=uuid.uuid4(), tenant_id=tenant_id, category="PRIORITY",
        code="HIGH", display_name="High", is_active=True,
    )
    exec_pass = MasterDataOption(
        id=uuid.uuid4(), tenant_id=tenant_id, category="TEST_STATUS",
        code="PASSED", display_name="Passed", is_active=True,
    )
    severity = MasterDataOption(
        id=uuid.uuid4(), tenant_id=tenant_id, category="SEVERITY",
        code="MAJOR", display_name="Major", is_active=True,
    )
    exec_type = MasterDataOption(
        id=uuid.uuid4(), tenant_id=tenant_id, category="EXECUTION_TYPE",
        code="MANUAL", display_name="Manual", is_active=True,
    )
    db.add_all([issue_type, priority, exec_pass, severity, exec_type])
    db.flush()

    project_a = Project(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        name="Alpha Project",
        project_name="Alpha Project",
        project_code="ALPH",
        slug="alph",
        is_active=True,
        project_owner_id=owner_user.id,
        created_by=admin_user.id,
    )
    project_b = Project(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        name="Beta Project",
        project_name="Beta Project",
        project_code="BETA",
        slug="beta",
        is_active=True,
        project_owner_id=admin_user.id,
        created_by=admin_user.id,
    )
    db.add_all([project_a, project_b])
    db.flush()

    team_alpha = Team(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        name="Team Alpha",
        is_active=True,
        created_by=admin_user.id,
    )
    db.add(team_alpha)
    db.flush()

    db.add_all([
        TeamMember(id=uuid.uuid4(), team_id=team_alpha.id, user_id=team_user.id),
        ProjectTeam(id=uuid.uuid4(), tenant_id=tenant_id, project_id=project_a.id, team_id=team_alpha.id),
        ProjectMember(id=uuid.uuid4(), tenant_id=tenant_id, project_id=project_a.id, user_id=reporter_user.id, project_role="Member", is_active=True),
        ProjectMember(id=uuid.uuid4(), tenant_id=tenant_id, project_id=project_a.id, user_id=dev_user.id, project_role="Developer", is_active=True),
        ProjectMember(id=uuid.uuid4(), tenant_id=tenant_id, project_id=project_a.id, user_id=proj_member_user.id, project_role="Member", is_active=True),
    ])
    db.flush()

    issue_unassigned = Issue(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        project_id=project_a.id,
        issue_key="ALPH-1",
        issue_number=1,
        issue_category="BUG",
        title="Unassigned Private Bug",
        issue_type_id=issue_type.id,
        priority_id=priority.id,
        severity_id=severity.id,
        steps_to_reproduce="1. Open app",
        workflow_id=issue_wf.id,
        current_state_id=st_issue.id,
        reporter_id=reporter_user.id,
    )
    issue_direct = Issue(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        project_id=project_a.id,
        issue_key="ALPH-2",
        issue_number=2,
        issue_category="BUG",
        title="Directly Assigned Bug",
        issue_type_id=issue_type.id,
        priority_id=priority.id,
        severity_id=severity.id,
        steps_to_reproduce="1. Open app",
        workflow_id=issue_wf.id,
        current_state_id=st_issue.id,
        reporter_id=reporter_user.id,
        assignee_id=dev_user.id,
    )
    issue_team = Issue(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        project_id=project_a.id,
        issue_key="ALPH-3",
        issue_number=3,
        issue_category="BUG",
        title="Team Assigned Bug",
        issue_type_id=issue_type.id,
        priority_id=priority.id,
        severity_id=severity.id,
        steps_to_reproduce="1. Open app",
        workflow_id=issue_wf.id,
        current_state_id=st_issue.id,
        reporter_id=reporter_user.id,
    )
    issue_beta = Issue(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        project_id=project_b.id,
        issue_key="BETA-1",
        issue_number=1,
        issue_category="BUG",
        title="Beta Secret Bug",
        issue_type_id=issue_type.id,
        priority_id=priority.id,
        severity_id=severity.id,
        steps_to_reproduce="1. Open app",
        workflow_id=issue_wf.id,
        current_state_id=st_issue.id,
        reporter_id=admin_user.id,
    )
    db.add_all([issue_unassigned, issue_direct, issue_team, issue_beta])
    db.flush()

    db.add_all([
        IssueAssignee(id=uuid.uuid4(), tenant_id=tenant_id, issue_id=issue_direct.id, user_id=dev_user.id),
        IssueTeam(id=uuid.uuid4(), tenant_id=tenant_id, issue_id=issue_team.id, team_id=team_alpha.id),
    ])

    suite_a = TestSuite(
        id=uuid.uuid4(), tenant_id=tenant_id, project_id=project_a.id,
        name="Alpha Suite", is_deleted=False,
    )
    suite_b = TestSuite(
        id=uuid.uuid4(), tenant_id=tenant_id, project_id=project_b.id,
        name="Beta Suite", is_deleted=False,
    )
    db.add_all([suite_a, suite_b])
    db.flush()

    case_a = TestCase(
        id=uuid.uuid4(), tenant_id=tenant_id, project_id=project_a.id,
        test_suite_id=suite_a.id, case_key="TC-A-1", case_number=1,
        title="Alpha Case", workflow_id=tc_wf.id, current_state_id=st_tc.id,
        priority_id=priority.id, execution_type_id=exec_type.id,
        created_by_user_id=owner_user.id, is_active=True, is_deleted=False,
    )
    case_b = TestCase(
        id=uuid.uuid4(), tenant_id=tenant_id, project_id=project_b.id,
        test_suite_id=suite_b.id, case_key="TC-B-1", case_number=1,
        title="Beta Case", workflow_id=tc_wf.id, current_state_id=st_tc.id,
        priority_id=priority.id, execution_type_id=exec_type.id,
        created_by_user_id=admin_user.id, is_active=True, is_deleted=False,
    )
    db.add_all([case_a, case_b])
    db.flush()

    run_a = TestRun(
        id=uuid.uuid4(), tenant_id=tenant_id, project_id=project_a.id,
        run_key="TR-A-1", run_number=1, name="Alpha Run",
        workflow_id=run_wf.id, current_state_id=st_run.id, created_by_user_id=owner_user.id,
    )
    run_b = TestRun(
        id=uuid.uuid4(), tenant_id=tenant_id, project_id=project_b.id,
        run_key="TR-B-1", run_number=1, name="Beta Run",
        workflow_id=run_wf.id, current_state_id=st_run.id, created_by_user_id=admin_user.id,
    )
    db.add_all([run_a, run_b])
    db.flush()

    res_a = TestExecutionResult(
        id=uuid.uuid4(), tenant_id=tenant_id, project_id=project_a.id,
        test_run_id=run_a.id, test_case_id=case_a.id, attempt_number=1,
        execution_status_id=exec_pass.id, executed_by_user_id=owner_user.id,
    )
    res_b = TestExecutionResult(
        id=uuid.uuid4(), tenant_id=tenant_id, project_id=project_b.id,
        test_run_id=run_b.id, test_case_id=case_b.id, attempt_number=1,
        execution_status_id=exec_pass.id, executed_by_user_id=admin_user.id,
    )
    db.add_all([res_a, res_b])
    db.commit()

    for u in all_users:
        db.refresh(u)
        _ = u.role

    try:
        # 1. Outsider isolation (no projects, no issues, no tests, 0 analytics)
        outsider_client = _make_client(outsider_user, tenant_id)
        assert outsider_client.get("/api/v1/projects").json()["items"] == []
        assert outsider_client.get(f"/api/v1/projects/{project_a.id}").status_code == 403
        assert outsider_client.post(
            "/api/v1/issues",
            json={
                "project_id": str(project_a.id),
                "issue_category": "BUG",
                "title": "Should Be Blocked",
                "issue_type_id": str(issue_type.id),
                "priority_id": str(priority.id),
                "severity_id": str(severity.id),
                "steps_to_reproduce": "1. Open app",
            },
        ).status_code == 403
        assert outsider_client.get("/api/v1/issues").json()["items"] == []
        assert outsider_client.get(f"/api/v1/issues/{issue_unassigned.id}").status_code == 403
        assert outsider_client.get("/api/v1/test-suites").json() == []
        assert outsider_client.get("/api/v1/test-cases").json()["items"] == []
        assert outsider_client.get("/api/v1/test-runs").json()["items"] == []
        assert outsider_client.get(f"/api/v1/test-suites/{suite_a.id}").status_code == 403
        assert outsider_client.get(f"/api/v1/test-cases/{case_a.id}").status_code == 403
        assert outsider_client.get(f"/api/v1/test-runs/{run_a.id}").status_code == 403
        assert outsider_client.get(f"/api/v1/test-runs/{run_a.id}/results/{res_a.id}").status_code == 403
        out_an = outsider_client.get("/api/v1/analytics/overview").json()
        assert out_an["kpis"]["total_issues"] == 0
        assert out_an["kpis"]["active_projects"] == 0
        assert out_an["kpis"]["total_test_runs"] == 0
        assert out_an["kpis"]["test_executions"] == 0
        assert out_an["project_health"] == []
        assert outsider_client.get("/api/v1/analytics/overview", params={"project_id": str(project_a.id)}).status_code == 403

        # 2. Project Member (Project A + Tests for A, but NOT unassigned/other bugs in A and NOT Project B)
        proj_mem_client = _make_client(proj_member_user, tenant_id)
        pm_proj_ids = {p["id"] for p in proj_mem_client.get("/api/v1/projects").json()["items"]}
        assert pm_proj_ids == {str(project_a.id)}
        assert proj_mem_client.get(f"/api/v1/projects/{project_b.id}").status_code == 403
        assert proj_mem_client.get(f"/api/v1/issues/{issue_unassigned.id}").status_code == 403
        assert proj_mem_client.get("/api/v1/issues").json()["items"] == []
        assert proj_mem_client.post(
            f"/api/v1/issues/{issue_unassigned.id}/comments",
            json={"comment_body": "Sneak", "is_internal": False},
        ).status_code == 403
        assert {c["id"] for c in proj_mem_client.get("/api/v1/test-cases").json()["items"]} == {str(case_a.id)}
        assert {r["id"] for r in proj_mem_client.get("/api/v1/test-runs").json()["items"]} == {str(run_a.id)}
        assert proj_mem_client.get(f"/api/v1/test-cases/{case_b.id}").status_code == 403
        assert proj_mem_client.get(f"/api/v1/test-runs/{run_b.id}").status_code == 403
        assert proj_mem_client.get("/api/v1/test-runs", params={"project_id": str(project_b.id)}).status_code == 403

        # 3. Team Member (Team Alpha -> Project A + Test Suites + Team-assigned bug)
        team_client = _make_client(team_user, tenant_id)
        team_proj_ids = {p["id"] for p in team_client.get("/api/v1/projects").json()["items"]}
        assert team_proj_ids == {str(project_a.id)}
        assert {s["id"] for s in team_client.get("/api/v1/test-suites").json()} == {str(suite_a.id)}
        team_issue_ids = {i["id"] for i in team_client.get("/api/v1/issues").json()["items"]}
        assert team_issue_ids == {str(issue_team.id)}
        assert team_client.get(f"/api/v1/issues/{issue_team.id}").status_code == 200
        assert team_client.get(f"/api/v1/issues/{issue_direct.id}").status_code == 403
        assert team_client.get(f"/api/v1/issues/{issue_unassigned.id}").status_code == 403

        # 4. Direct Bug Assignee
        dev_client = _make_client(dev_user, tenant_id)
        dev_issue_ids = {i["id"] for i in dev_client.get("/api/v1/issues").json()["items"]}
        assert dev_issue_ids == {str(issue_direct.id)}
        assert dev_client.get(f"/api/v1/issues/{issue_unassigned.id}").status_code == 403
        assert dev_client.get(f"/api/v1/issues/{issue_team.id}").status_code == 403
        assert dev_client.get(f"/api/v1/issues/{issue_direct.id}").status_code == 200
        dev_an = dev_client.get("/api/v1/analytics/overview").json()
        assert dev_an["kpis"]["total_issues"] == 1
        assert dev_an["kpis"]["active_projects"] == 1
        assert dev_an["kpis"]["total_test_runs"] == 1
        assert dev_an["kpis"]["test_executions"] == 1

        # 5. Reporter (sees all bugs they reported including unassigned)
        reporter_client = _make_client(reporter_user, tenant_id)
        rep_issue_ids = {i["id"] for i in reporter_client.get("/api/v1/issues").json()["items"]}
        assert rep_issue_ids == {str(issue_unassigned.id), str(issue_direct.id), str(issue_team.id)}
        assert reporter_client.get(f"/api/v1/issues/{issue_unassigned.id}").status_code == 200

        # 6. Project Owner (automatically sees all bugs in their owned project, including unassigned, but not Project B)
        owner_client = _make_client(owner_user, tenant_id)
        owner_issue_ids = {i["id"] for i in owner_client.get("/api/v1/issues").json()["items"]}
        assert owner_issue_ids == {str(issue_unassigned.id), str(issue_direct.id), str(issue_team.id)}
        assert owner_client.get(f"/api/v1/issues/{issue_unassigned.id}").status_code == 200
        assert owner_client.get(f"/api/v1/issues/{issue_beta.id}").status_code == 403
        owner_an = owner_client.get("/api/v1/analytics/overview").json()
        assert owner_an["kpis"]["total_issues"] == 3
        assert owner_an["kpis"]["active_projects"] == 1

        # 7. Tenant Admin bypass
        admin_client = _make_client(admin_user, tenant_id)
        admin_proj_ids = {p["id"] for p in admin_client.get("/api/v1/projects").json()["items"]}
        assert admin_proj_ids == {str(project_a.id), str(project_b.id)}
        admin_issue_ids = {i["id"] for i in admin_client.get("/api/v1/issues").json()["items"]}
        assert admin_issue_ids == {
            str(issue_unassigned.id),
            str(issue_direct.id),
            str(issue_team.id),
            str(issue_beta.id),
        }
        admin_an = admin_client.get("/api/v1/analytics/overview").json()
        assert admin_an["kpis"]["total_issues"] == 4
        assert admin_an["kpis"]["active_projects"] == 2
        assert admin_an["kpis"]["total_test_runs"] == 2
        assert admin_an["kpis"]["test_executions"] == 2

        # 6. Project-only assignee guard: cannot assign outsider to bug in Project A
        bad_assign = admin_client.post(
            "/api/v1/issues",
            json={
                "project_id": str(project_a.id),
                "issue_category": "BUG",
                "title": "Blocked Outsider Assignment",
                "issue_type_id": str(issue_type.id),
                "priority_id": str(priority.id),
                "severity_id": str(severity.id),
                "steps_to_reproduce": "1. Open app",
                "assignee_id": str(outsider_user.id),
            },
        )
        assert bad_assign.status_code == 400
        assert "not assigned to this project" in bad_assign.json()["detail"].lower()
    finally:
        app.dependency_overrides.clear()
        db.rollback()
        db.query(TestExecutionResult).filter(TestExecutionResult.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(TestRun).filter(TestRun.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(TestCase).filter(TestCase.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(TestSuite).filter(TestSuite.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(IssueComment).filter(IssueComment.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(IssueHistory).filter(IssueHistory.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(IssueTeam).filter(IssueTeam.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(IssueAssignee).filter(IssueAssignee.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(Issue).filter(Issue.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(ProjectTeam).filter(ProjectTeam.project_id.in_([project_a.id, project_b.id])).delete(synchronize_session=False)
        db.query(ProjectMember).filter(ProjectMember.project_id.in_([project_a.id, project_b.id])).delete(synchronize_session=False)
        db.query(TeamMember).filter(TeamMember.team_id == team_alpha.id).delete(synchronize_session=False)
        db.query(Team).filter(Team.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(Project).filter(Project.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(Workflow).filter(Workflow.tenant_id == tenant_id).update({"is_active": False}, synchronize_session=False)
        db.flush()
        db.query(WorkflowState).filter(
            WorkflowState.workflow_id.in_([issue_wf.id, tc_wf.id, run_wf.id])
        ).delete(synchronize_session=False)
        db.query(Workflow).filter(Workflow.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(MasterDataOption).filter(MasterDataOption.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(User).filter(User.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(Role).filter(Role.tenant_id == tenant_id).delete(synchronize_session=False)
        db.query(Tenant).filter(Tenant.id == tenant_id).delete(synchronize_session=False)
        db.commit()
        db.close()
