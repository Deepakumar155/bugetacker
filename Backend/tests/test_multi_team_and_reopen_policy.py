"""
Test Suite: Multiple Teams per Project, Multi-Assignee & Team Bug Assignment, and Reopen Timeline Policy
"""
import uuid
from datetime import datetime, timezone, timedelta
import pytest
from fastapi.testclient import TestClient

from app.main import app
from core.database import SessionLocal
from models.tenant import Tenant
from models.user import User
from models.role import Role
from models.project import Project, ProjectMember, ProjectTeam
from models.team import Team, TeamMember
from models.workflow import Workflow, WorkflowState, WorkflowTransition
from models.master_data import MasterDataOption
from models.issue import Issue, IssueAssignee, IssueTeam
from core.security import create_token


@pytest.fixture
def test_setup():
    db = SessionLocal()
    tenant_id = uuid.uuid4()
    tenant = Tenant(
        id=tenant_id,
        tenant_name="Policy Test Tenant",
        slug=f"policy-test-{uuid.uuid4().hex[:6]}",
        is_active=True,
        settings={"reopen_grace_period_days": 5}
    )
    db.add(tenant)
    db.commit()

    role = Role(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        role_name="Admin",
        permissions={"admin": True},
        is_active=True
    )
    db.add(role)
    db.commit()

    user = User(
        id=uuid.uuid4(),
        email=f"tester-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="fakehash",
        first_name="Alice",
        last_name="Tester",
        tenant_id=tenant_id,
        role_id=role.id,
        is_active=True,
        is_platform_admin=False,
        is_email_verified=True,
    )
    user2 = User(
        id=uuid.uuid4(),
        email=f"dev-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="fakehash",
        first_name="Bob",
        last_name="Frontend",
        tenant_id=tenant_id,
        role_id=role.id,
        is_active=True,
        is_platform_admin=False,
        is_email_verified=True,
    )
    db.add_all([user, user2])
    db.commit()

    # Create Teams
    team_fe = Team(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        name="Frontend Squad",
        description="Frontend engineers",
        is_active=True,
    )
    team_be = Team(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        name="Backend Squad",
        description="Backend engineers",
        is_active=True,
    )
    db.add_all([team_fe, team_be])
    db.commit()

    # Create Workflow for BUG
    wf = Workflow(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        name="Bug Lifecycle WF",
        entity_type="BUG",
        is_default=True,
        is_active=True
    )
    db.add(wf)
    db.commit()

    s_open = WorkflowState(
        id=uuid.uuid4(),
        workflow_id=wf.id,
        name="Open",
        state_category="OPEN",
        is_initial=True,
        is_terminal=False,
        sort_order=1
    )
    s_fixing = WorkflowState(
        id=uuid.uuid4(),
        workflow_id=wf.id,
        name="In Fixing",
        state_category="IN_PROGRESS",
        is_initial=False,
        is_terminal=False,
        sort_order=2
    )
    s_retest = WorkflowState(
        id=uuid.uuid4(),
        workflow_id=wf.id,
        name="Ready for Retest",
        state_category="UNDER_REVIEW",
        is_initial=False,
        is_terminal=False,
        sort_order=3
    )
    s_closed = WorkflowState(
        id=uuid.uuid4(),
        workflow_id=wf.id,
        name="Closed",
        state_category="CLOSED",
        is_initial=False,
        is_terminal=True,
        sort_order=4
    )
    db.add_all([s_open, s_fixing, s_retest, s_closed])
    db.commit()

    # Transitions
    t_open_fixing = WorkflowTransition(
        id=uuid.uuid4(),
        workflow_id=wf.id,
        from_state_id=s_open.id,
        to_state_id=s_fixing.id,
        name="Start Fixing"
    )
    t_fixing_retest = WorkflowTransition(
        id=uuid.uuid4(),
        workflow_id=wf.id,
        from_state_id=s_fixing.id,
        to_state_id=s_retest.id,
        name="Submit for Retest"
    )
    t_retest_closed = WorkflowTransition(
        id=uuid.uuid4(),
        workflow_id=wf.id,
        from_state_id=s_retest.id,
        to_state_id=s_closed.id,
        name="Verify and Close"
    )
    t_closed_open = WorkflowTransition(
        id=uuid.uuid4(),
        workflow_id=wf.id,
        from_state_id=s_closed.id,
        to_state_id=s_open.id,
        name="Reopen Bug"
    )
    db.add_all([t_open_fixing, t_fixing_retest, t_retest_closed, t_closed_open])
    db.commit()

    # Master Data options
    m_type = MasterDataOption(
        id=uuid.uuid4(),
        category="ISSUE_TYPE",
        code="BUG",
        display_name="Bug",
        tenant_id=tenant_id,
        is_active=True
    )
    m_prio = MasterDataOption(
        id=uuid.uuid4(),
        category="PRIORITY",
        code="HIGH",
        display_name="High",
        tenant_id=tenant_id,
        is_active=True
    )
    m_sev = MasterDataOption(
        id=uuid.uuid4(),
        category="SEVERITY",
        code="MAJOR",
        display_name="Major",
        tenant_id=tenant_id,
        is_active=True
    )
    db.add_all([m_type, m_prio, m_sev])
    db.commit()

    # Project with multiple teams
    project = Project(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        name="Multi Team Project",
        slug="mtp",
        project_code="MTP",
        project_owner_id=user.id,
        is_active=True,
        settings={"reopen_grace_period_days": 5}
    )
    db.add(project)
    db.commit()

    # Assign team members & project teams
    pm = ProjectMember(tenant_id=tenant_id, project_id=project.id, user_id=user.id, role_id=role.id, project_role="Owner", is_active=True)
    pt1 = ProjectTeam(tenant_id=tenant_id, project_id=project.id, team_id=team_fe.id)
    pt2 = ProjectTeam(tenant_id=tenant_id, project_id=project.id, team_id=team_be.id)
    db.add_all([pm, pt1, pt2])
    db.commit()

    token = create_token(user_id=user.id, role="Admin", tenant_id=tenant_id)

    yield {
        "db": db,
        "tenant": tenant,
        "project": project,
        "user1": user,
        "user2": user2,
        "team_fe": team_fe,
        "team_be": team_be,
        "wf": wf,
        "states": {"open": s_open, "fixing": s_fixing, "retest": s_retest, "closed": s_closed},
        "transitions": {
            "open_fixing": t_open_fixing,
            "fixing_retest": t_fixing_retest,
            "retest_closed": t_retest_closed,
            "closed_open": t_closed_open
        },
        "m_type": m_type,
        "m_prio": m_prio,
        "m_sev": m_sev,
        "token": token
    }

    # Cleanup
    db.close()


def test_multi_team_and_multi_assignee_bug_lifecycle(test_setup):
    token = test_setup["token"]
    headers = {"Authorization": f"Bearer {token}"}
    client = TestClient(app)

    project_id = str(test_setup["project"].id)
    u1_id = str(test_setup["user1"].id)
    u2_id = str(test_setup["user2"].id)
    team_fe_id = str(test_setup["team_fe"].id)
    team_be_id = str(test_setup["team_be"].id)

    # 1. Verify project teams endpoint
    res_teams = client.get(f"/api/v1/projects/{project_id}/teams", headers=headers)
    assert res_teams.status_code == 200
    teams_data = res_teams.json()
    assert len(teams_data) == 2
    team_names = {t["team_name"] for t in teams_data}
    assert "Frontend Squad" in team_names
    assert "Backend Squad" in team_names

    # 2. Create a bug assigned to multiple people (Frontend + Backend) and multiple teams
    bug_payload = {
        "project_id": project_id,
        "issue_category": "BUG",
        "title": "Payment gateway drops request on slow network",
        "issue_type_id": str(test_setup["m_type"].id),
        "priority_id": str(test_setup["m_prio"].id),
        "severity_id": str(test_setup["m_sev"].id),
        "steps_to_reproduce": "1. Throttle network\n2. Click Pay\n3. Request times out",
        "assignee_ids": [u1_id, u2_id],
        "team_ids": [team_fe_id, team_be_id],
    }
    res_bug = client.post("/api/v1/issues", json=bug_payload, headers=headers)
    assert res_bug.status_code == 201, res_bug.text
    bug_data = res_bug.json()
    bug_id = bug_data["id"]

    # Verify both assignees and both teams are returned
    assert len(bug_data["assignees"]) == 2
    assert len(bug_data["teams"]) == 2
    assigned_user_ids = {a["id"] for a in bug_data["assignees"]}
    assert u1_id in assigned_user_ids
    assert u2_id in assigned_user_ids
    assigned_team_ids = {t["id"] for t in bug_data["teams"]}
    assert team_fe_id in assigned_team_ids
    assert team_be_id in assigned_team_ids

    # 3. Transition: Open -> In Fixing (Developers fixing)
    t_open_fixing = str(test_setup["transitions"]["open_fixing"].id)
    res_t1 = client.post(f"/api/v1/issues/{bug_id}/transitions", json={"transition_id": t_open_fixing}, headers=headers)
    assert res_t1.status_code == 200

    # 4. Transition: In Fixing -> Ready for Retest (Fix completed)
    t_fixing_retest = str(test_setup["transitions"]["fixing_retest"].id)
    res_t2 = client.post(f"/api/v1/issues/{bug_id}/transitions", json={"transition_id": t_fixing_retest}, headers=headers)
    assert res_t2.status_code == 200

    # 5. Transition: Ready for Retest -> Closed (Tester verified)
    t_retest_closed = str(test_setup["transitions"]["retest_closed"].id)
    res_t3 = client.post(f"/api/v1/issues/{bug_id}/transitions", json={"transition_id": t_retest_closed}, headers=headers)
    assert res_t3.status_code == 200
    closed_bug = res_t3.json()
    assert closed_bug["closed_at"] is not None

    # 6. Reopen Within Window (e.g. closed just now, grace period is 5 days) -> Must succeed!
    t_closed_open = str(test_setup["transitions"]["closed_open"].id)
    res_reopen = client.post(f"/api/v1/issues/{bug_id}/transitions", json={"transition_id": t_closed_open}, headers=headers)
    assert res_reopen.status_code == 200
    reopened_bug = res_reopen.json()
    assert reopened_bug["closed_at"] is None

    # 7. Close it again
    client.post(f"/api/v1/issues/{bug_id}/transitions", json={"transition_id": t_open_fixing}, headers=headers)
    client.post(f"/api/v1/issues/{bug_id}/transitions", json={"transition_id": t_fixing_retest}, headers=headers)
    client.post(f"/api/v1/issues/{bug_id}/transitions", json={"transition_id": t_retest_closed}, headers=headers)

    # 8. Artificially advance closed_at to 10 days ago (window is 5 days) -> Reopening must be BLOCKED!
    db = test_setup["db"]
    issue_obj = db.query(Issue).filter(Issue.id == uuid.UUID(bug_id)).first()
    issue_obj.closed_at = datetime.now(timezone.utc) - timedelta(days=10)
    db.commit()

    res_blocked = client.post(f"/api/v1/issues/{bug_id}/transitions", json={"transition_id": t_closed_open}, headers=headers)
    assert res_blocked.status_code == 400
    assert "cannot be reopened" in res_blocked.json()["detail"]
    assert "5 days" in res_blocked.json()["detail"]
