import uuid
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.main import app
from core.database import SessionLocal
from core.dependencies import get_current_tenant_id, get_current_user
from models.master_data import MasterDataOption
from models.role import Role
from models.tenant import Tenant
from models.user import User
from models.workflow import Workflow, WorkflowState, WorkflowTransition
from schemas.issue import IssueCategory, IssueCreate, IssueTransitionRequest, IssueUpdate
from schemas.test_execution import TestExecutionResultCreate, TestRunCreate, TestRunTransitionRequest, TestRunUpdate
from schemas.test_management import (
    TestCaseCreate,
    TestCaseTransitionRequest,
    TestCaseUpdate,
    TestStepCreate,
    TestSuiteCreate,
)
from schemas.time_log import TimeLogCreate
from services.issue_service import IssueService
from services.test_execution_service import TestExecutionResultService, TestRunService
from services.test_management_service import TestCaseService, TestStepService, TestSuiteService
from services.time_log_service import TimeLogService


@pytest.fixture(scope="module")
def db_session():
    db = SessionLocal()
    yield db
    db.close()


@pytest.fixture(scope="module")
def guard_ctx(db_session: Session):
    tenant = Tenant(
        id=uuid.uuid4(),
        tenant_name="Lifecycle Guards Tenant",
        slug=f"lc-guard-{uuid.uuid4().hex[:6]}",
        is_active=True,
    )
    db_session.add(tenant)
    db_session.commit()
    db_session.refresh(tenant)

    admin_role = Role(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        role_name="Admin",
        description="Admin",
        permissions={
            "admin": True,
            "workflow:manage": True,
            "issue:manage": True,
            "test_case:manage": True,
            "test_runs:create": True,
            "test_runs:update": True,
            "test_runs:execute": True,
        },
        is_active=True,
    )
    dev_role = Role(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        role_name="Developer",
        description="Developer",
        permissions={"issue:read": True, "issue:transition": True},
        is_active=True,
    )
    qa_role = Role(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        role_name="QA Lead",
        description="QA Lead",
        permissions={"issue:read": True, "issue:transition": True},
        is_active=True,
    )
    db_session.add_all([admin_role, dev_role, qa_role])
    db_session.commit()

    admin_user = User(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        role_id=admin_role.id,
        email=f"lg-admin-{uuid.uuid4().hex[:5]}@example.com",
        password_hash="hashed",
        first_name="Admin",
        last_name="Guard",
        is_active=True,
    )
    dev_user = User(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        role_id=dev_role.id,
        email=f"lg-dev-{uuid.uuid4().hex[:5]}@example.com",
        password_hash="hashed",
        first_name="Dev",
        last_name="Guard",
        is_active=True,
    )
    db_session.add_all([admin_user, dev_user])
    db_session.commit()

    project_id = uuid.uuid4()
    db_session.execute(
        text(
            "INSERT INTO projects (id, tenant_id, name, slug, settings, is_active, created_at, updated_at) "
            "VALUES (:id, :t, 'Lifecycle Project', :slug, '{}', true, now(), now())"
        ),
        {"id": str(project_id), "t": str(tenant.id), "slug": f"LG-{project_id.hex[:5].upper()}"},
    )
    db_session.execute(
        text(
            "INSERT INTO project_members (id, tenant_id, project_id, user_id, project_role, is_active) "
            "VALUES (:id, :t, :p, :u, 'Developer', true)"
        ),
        {"id": str(uuid.uuid4()), "t": str(tenant.id), "p": str(project_id), "u": str(dev_user.id)},
    )
    db_session.commit()

    yield {
        "tenant": tenant,
        "admin": admin_user,
        "dev": dev_user,
        "project_id": project_id,
    }

    db_session.rollback()
    db_session.expire_all()
    db_session.execute(text("DELETE FROM time_logs WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.execute(text("DELETE FROM test_execution_results WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.execute(text("DELETE FROM test_run_cases WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.execute(text("DELETE FROM test_runs WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.execute(text("DELETE FROM test_steps WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.execute(text("DELETE FROM test_cases WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.execute(text("DELETE FROM test_suites WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.execute(text("DELETE FROM issues WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.execute(text("DELETE FROM project_members WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.execute(text("DELETE FROM projects WHERE tenant_id = :t"), {"t": str(tenant.id)})
    for wf in db_session.query(Workflow).filter(Workflow.tenant_id == tenant.id).all():
        wf.is_active = False
    db_session.commit()
    for wf in db_session.query(Workflow).filter(Workflow.tenant_id == tenant.id).all():
        db_session.delete(wf)
    db_session.execute(text("DELETE FROM users WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.execute(text("DELETE FROM roles WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.execute(text("DELETE FROM tenants WHERE id = :t"), {"t": str(tenant.id)})
    db_session.commit()


def test_closed_issue_blocks_edit_and_time_log_until_reopened(db_session: Session, guard_ctx: dict):
    tenant = guard_ctx["tenant"]
    admin = guard_ctx["admin"]
    project_id = guard_ctx["project_id"]

    issue_type = db_session.query(MasterDataOption).filter(
        MasterDataOption.tenant_id.is_(None),
        MasterDataOption.category == "ISSUE_TYPE",
    ).first()
    priority = db_session.query(MasterDataOption).filter(
        MasterDataOption.tenant_id.is_(None),
        MasterDataOption.category == "PRIORITY",
    ).first()

    issue = IssueService.create_issue(
        db=db_session,
        data=IssueCreate(
            project_id=project_id,
            issue_category=IssueCategory.ISSUE,
            title="Guard Issue",
            issue_type_id=issue_type.id,
            priority_id=priority.id,
        ),
        current_user=admin,
        tenant_id=tenant.id,
    )

    # Walk issue through to Closed
    transitions = db_session.query(WorkflowTransition).filter(
        WorkflowTransition.workflow_id == issue.workflow_id
    ).all()
    states = {
        s.id: s
        for s in db_session.query(WorkflowState).filter(WorkflowState.workflow_id == issue.workflow_id).all()
    }
    by_name = {t.name: t for t in transitions}
    for tr_name in ("Start Progress", "Submit for Review", "Complete Task", "Close Issue"):
        issue = IssueService.transition_issue(
            db=db_session,
            issue_id=issue.id,
            data=IssueTransitionRequest(transition_id=by_name[tr_name].id),
            current_user=admin,
            tenant_id=tenant.id,
        )
    assert states[issue.current_state_id].state_category == "CLOSED"

    with pytest.raises(HTTPException) as edit_exc:
        IssueService.update_issue(
            db=db_session,
            issue_id=issue.id,
            data=IssueUpdate(title="Mutated Closed Title"),
            current_user=admin,
            tenant_id=tenant.id,
        )
    assert edit_exc.value.status_code == 400

    with pytest.raises(HTTPException) as log_exc:
        TimeLogService.create_time_log(
            tenant_id=tenant.id,
            user_id=admin.id,
            data=TimeLogCreate(issue_id=issue.id, hours=1.5),
            db=db_session,
        )
    assert log_exc.value.status_code == 400

    # Reopen unlocks editing & time logging
    issue = IssueService.transition_issue(
        db=db_session,
        issue_id=issue.id,
        data=IssueTransitionRequest(transition_id=by_name["Reopen Issue"].id),
        current_user=admin,
        tenant_id=tenant.id,
    )
    updated = IssueService.update_issue(
        db=db_session,
        issue_id=issue.id,
        data=IssueUpdate(title="Reopened Issue Title"),
        current_user=admin,
        tenant_id=tenant.id,
    )
    assert updated.title == "Reopened Issue Title"
    log_row = TimeLogService.create_time_log(
        tenant_id=tenant.id,
        user_id=admin.id,
        data=TimeLogCreate(issue_id=issue.id, hours=1.0),
        db=db_session,
    )
    assert float(log_row["hours"]) == 1.0


def test_test_case_approved_and_deprecated_guards(db_session: Session, guard_ctx: dict):
    tenant = guard_ctx["tenant"]
    admin = guard_ctx["admin"]
    project_id = guard_ctx["project_id"]

    suite = TestSuiteService.create_suite(
        db=db_session,
        data=TestSuiteCreate(project_id=project_id, name=f"Guard Suite {uuid.uuid4().hex[:4]}"),
        current_user=admin,
        tenant_id=tenant.id,
    )
    tc_draft = TestCaseService.create_test_case(
        db=db_session,
        data=TestCaseCreate(project_id=project_id, test_suite_id=suite.id, title="Editable Draft Case"),
        current_user=admin,
        tenant_id=tenant.id,
    )
    tc_target = TestCaseService.create_test_case(
        db=db_session,
        data=TestCaseCreate(project_id=project_id, test_suite_id=suite.id, title="Lifecycle Case"),
        current_user=admin,
        tenant_id=tenant.id,
    )

    transitions = {
        t.name: t
        for t in db_session.query(WorkflowTransition).filter(
            WorkflowTransition.workflow_id == tc_target.workflow_id
        ).all()
    }
    tc_target = TestCaseService.transition_test_case(
        db=db_session,
        case_id=tc_target.id,
        data=TestCaseTransitionRequest(transition_id=transitions["Submit for Review"].id),
        current_user=admin,
        tenant_id=tenant.id,
    )
    tc_target = TestCaseService.transition_test_case(
        db=db_session,
        case_id=tc_target.id,
        data=TestCaseTransitionRequest(transition_id=transitions["Approve"].id),
        current_user=admin,
        tenant_id=tenant.id,
    )

    # Approved test case blocks editing & step addition
    with pytest.raises(HTTPException) as approved_upd:
        TestCaseService.update_test_case(
            db=db_session,
            case_id=tc_target.id,
            data=TestCaseUpdate(title="Sneaky Edit"),
            current_user=admin,
            tenant_id=tenant.id,
        )
    assert approved_upd.value.status_code == 400

    with pytest.raises(HTTPException) as approved_step:
        TestStepService.add_step(
            db=db_session,
            test_case_id=tc_target.id,
            data=TestStepCreate(step_number=1, action="Click button", expected_result="Works"),
            current_user=admin,
            tenant_id=tenant.id,
        )
    assert approved_step.value.status_code == 400

    # Deprecate blocks editing AND adding to a Test Run (explicit or include_all_cases)
    tc_target = TestCaseService.transition_test_case(
        db=db_session,
        case_id=tc_target.id,
        data=TestCaseTransitionRequest(transition_id=transitions["Deprecate"].id),
        current_user=admin,
        tenant_id=tenant.id,
    )
    with pytest.raises(HTTPException) as dep_run:
        TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(project_id=project_id, name="Deprecated Rejected Run", test_case_ids=[tc_target.id]),
            current_user=admin,
            tenant_id=tenant.id,
        )
    assert dep_run.value.status_code == 400

    all_run = TestRunService.create_test_run(
        db=db_session,
        data=TestRunCreate(project_id=project_id, name="All Eligible Run", include_all_cases=True),
        current_user=admin,
        tenant_id=tenant.id,
    )
    run_case_ids = {rc.test_case_id for rc in TestRunService.list_run_cases(db_session, all_run.id, tenant.id)}
    assert tc_draft.id in run_case_ids
    assert tc_target.id not in run_case_ids


def test_test_run_paused_terminal_and_auto_start_guards(db_session: Session, guard_ctx: dict):
    tenant = guard_ctx["tenant"]
    admin = guard_ctx["admin"]
    project_id = guard_ctx["project_id"]

    suite = TestSuiteService.create_suite(
        db=db_session,
        data=TestSuiteCreate(project_id=project_id, name=f"Run Guard Suite {uuid.uuid4().hex[:4]}"),
        current_user=admin,
        tenant_id=tenant.id,
    )
    tc = TestCaseService.create_test_case(
        db=db_session,
        data=TestCaseCreate(project_id=project_id, test_suite_id=suite.id, title="Run Guard Case"),
        current_user=admin,
        tenant_id=tenant.id,
    )
    run = TestRunService.create_test_run(
        db=db_session,
        data=TestRunCreate(project_id=project_id, name="Run Guard Cycle", test_case_ids=[tc.id]),
        current_user=admin,
        tenant_id=tenant.id,
    )
    passed_opt = db_session.query(MasterDataOption).filter(
        MasterDataOption.tenant_id.is_(None),
        MasterDataOption.category == "TEST_STATUS",
        MasterDataOption.code == "PASSED",
    ).first()

    # Posting a result from Planned auto-starts the run to In Progress
    res = TestExecutionResultService.create_result(
        db=db_session,
        test_run_id=run.id,
        data=TestExecutionResultCreate(test_case_id=tc.id, execution_status_id=passed_opt.id),
        current_user=admin,
        tenant_id=tenant.id,
    )
    assert res.id is not None
    refreshed_run = TestRunService.get_test_run_by_id(db_session, run.id, tenant_id=tenant.id)
    assert refreshed_run.status == "In Progress"

    # Pausing blocks recording new results
    tr_by_name = {}
    for t in db_session.query(WorkflowTransition).filter(WorkflowTransition.workflow_id == run.workflow_id).all():
        tr_by_name[(t.from_state.name, t.name)] = t

    refreshed_run = TestRunService.transition_test_run(
        db=db_session,
        run_id=run.id,
        data=TestRunTransitionRequest(transition_id=tr_by_name[("In Progress", "Pause Run")].id),
        current_user=admin,
        tenant_id=tenant.id,
    )
    assert refreshed_run.status == "Paused"

    with pytest.raises(HTTPException) as paused_exc:
        TestExecutionResultService.create_result(
            db=db_session,
            test_run_id=run.id,
            data=TestExecutionResultCreate(test_case_id=tc.id, execution_status_id=passed_opt.id),
            current_user=admin,
            tenant_id=tenant.id,
        )
    assert paused_exc.value.status_code == 400

    # Complete Run locks execution and updates
    refreshed_run = TestRunService.transition_test_run(
        db=db_session,
        run_id=run.id,
        data=TestRunTransitionRequest(transition_id=tr_by_name[("Paused", "Complete Run")].id),
        current_user=admin,
        tenant_id=tenant.id,
    )
    assert refreshed_run.status == "Completed"

    with pytest.raises(HTTPException) as comp_res_exc:
        TestExecutionResultService.create_result(
            db=db_session,
            test_run_id=run.id,
            data=TestExecutionResultCreate(test_case_id=tc.id, execution_status_id=passed_opt.id),
            current_user=admin,
            tenant_id=tenant.id,
        )
    assert comp_res_exc.value.status_code == 400

    with pytest.raises(HTTPException) as comp_upd_exc:
        TestRunService.update_test_run(
            db=db_session,
            run_id=run.id,
            data=TestRunUpdate(name="Renamed After Completed"),
            current_user=admin,
            tenant_id=tenant.id,
        )
    assert comp_upd_exc.value.status_code == 400


def test_allowed_roles_ui_contract_enforced(db_session: Session, guard_ctx: dict):
    tenant = guard_ctx["tenant"]
    admin = guard_ctx["admin"]
    dev = guard_ctx["dev"]
    project_id = guard_ctx["project_id"]

    global_issue_wf = db_session.query(Workflow).filter(
        Workflow.tenant_id.is_(None),
        Workflow.entity_type == "ISSUE",
        Workflow.is_active.is_(True),
    ).first()

    app.dependency_overrides[get_current_tenant_id] = lambda: tenant.id
    app.dependency_overrides[get_current_user] = lambda: admin
    client = TestClient(app)

    cloned_id = None
    try:
        clone_resp = client.post(
            f"/api/v1/workflows/{global_issue_wf.id}/clone",
            json={"name": f"Role Guard WF {uuid.uuid4().hex[:4]}", "is_default": False},
        )
        assert clone_resp.status_code == 201
        cloned = clone_resp.json()
        cloned_id = cloned["id"]
        first_tr = next(t for t in cloned["transitions"] if t["name"] == "Start Progress")

        upd_resp = client.put(
            f"/api/v1/workflows/transitions/{first_tr['id']}",
            json={"allowed_roles": ["QA Lead"]},
        )
        assert upd_resp.status_code == 200
        assert upd_resp.json()["allowed_roles"] == ["QA Lead"]

        issue_type = db_session.query(MasterDataOption).filter(
            MasterDataOption.tenant_id.is_(None),
            MasterDataOption.category == "ISSUE_TYPE",
        ).first()
        priority = db_session.query(MasterDataOption).filter(
            MasterDataOption.tenant_id.is_(None),
            MasterDataOption.category == "PRIORITY",
        ).first()
        issue = IssueService.create_issue(
            db=db_session,
            data=IssueCreate(
                project_id=project_id,
                issue_category=IssueCategory.ISSUE,
                title="Role Gated Issue",
                issue_type_id=issue_type.id,
                priority_id=priority.id,
                workflow_id=uuid.UUID(cloned_id),
                assignee_id=dev.id,
            ),
            current_user=admin,
            tenant_id=tenant.id,
        )

        # Non-admin Developer user is blocked from QA Lead-only transition
        with pytest.raises(HTTPException) as role_exc:
            IssueService.transition_issue(
                db=db_session,
                issue_id=issue.id,
                data=IssueTransitionRequest(transition_id=uuid.UUID(first_tr["id"])),
                current_user=dev,
                tenant_id=tenant.id,
            )
        assert role_exc.value.status_code == 403
        assert "not authorized" in role_exc.value.detail.lower()
    finally:
        app.dependency_overrides.clear()
        if cloned_id:
            db_session.execute(text("DELETE FROM issues WHERE workflow_id = :w"), {"w": cloned_id})
            db_session.commit()
            client.delete(f"/api/v1/workflows/{cloned_id}")
