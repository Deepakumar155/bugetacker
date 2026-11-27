import uuid
import pytest
from fastapi import HTTPException
from sqlalchemy.orm import Session

from core.database import SessionLocal
from models.master_data import MasterDataOption
from models.project import Project, ProjectMember
from models.role import Role
from models.tenant import Tenant
from models.test_management import TestSuite, TestCase
from models.user import User
from models.workflow import Workflow, WorkflowState, WorkflowTransition
from schemas.issue import IssueCategory, IssueCreate, IssueUpdate
from schemas.test_execution import TestExecutionResultCreate, TestRunCreate
from schemas.time_log import TimeLogCreate
from services.issue_service import IssueService
from services.test_execution_service import TestExecutionResultService, TestRunService
from services.time_log_service import TimeLogService


@pytest.fixture()
def db_session():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def test_workflow_state_rules_across_entities(db_session: Session):
    tid = uuid.uuid4()
    tenant = Tenant(
        id=tid,
        tenant_name=f"Rules Tenant {tid.hex[:6]}",
        slug=f"rules-{tid.hex[:6]}",
        is_active=True,
    )
    db_session.add(tenant)

    role = Role(
        id=uuid.uuid4(),
        tenant_id=tid,
        role_name="Admin",
        permissions={"admin": True},
        is_active=True,
    )
    db_session.add(role)
    db_session.flush()

    user = User(
        id=uuid.uuid4(),
        tenant_id=tid,
        email=f"admin-{tid.hex[:6]}@rules.test",
        first_name="Rules",
        last_name="Admin",
        password_hash="hash",
        role_id=role.id,
        is_active=True,
    )
    db_session.add(user)
    db_session.flush()

    project = Project(
        id=uuid.uuid4(),
        tenant_id=tid,
        name="Rules Project",
        project_name="Rules Project",
        project_code=f"RL{tid.hex[:4].upper()}",
        slug=f"rl-{tid.hex[:6]}",
        is_active=True,
        project_owner_id=user.id,
        created_by=user.id,
    )
    db_session.add(project)
    db_session.flush()

    db_session.add(
        ProjectMember(
            id=uuid.uuid4(),
            tenant_id=tid,
            project_id=project.id,
            user_id=user.id,
            project_role="Owner",
            is_active=True,
        )
    )

    # Custom TEST_CASE workflow: Draft (allow_test_run=False), Approved (allow_test_run=True)
    tc_wf = Workflow(
        id=uuid.uuid4(),
        tenant_id=tid,
        name="Rules TC WF",
        entity_type="TEST_CASE",
        is_default=True,
        is_active=True,
    )
    tr_wf = Workflow(
        id=uuid.uuid4(),
        tenant_id=tid,
        name="Rules TR WF",
        entity_type="TEST_RUN",
        is_default=True,
        is_active=True,
    )
    iss_wf = Workflow(
        id=uuid.uuid4(),
        tenant_id=tid,
        name="Rules Issue WF",
        entity_type="ISSUE",
        is_default=True,
        is_active=True,
    )
    db_session.add_all([tc_wf, tr_wf, iss_wf])
    db_session.flush()

    tc_draft = WorkflowState(
        id=uuid.uuid4(),
        workflow_id=tc_wf.id,
        name="Draft",
        state_category="OPEN",
        is_initial=True,
        is_terminal=False,
        sort_order=1,
        rules={"allow_edit": True, "allow_test_run": False},
    )
    tc_approved = WorkflowState(
        id=uuid.uuid4(),
        workflow_id=tc_wf.id,
        name="Approved",
        state_category="RESOLVED",
        is_initial=False,
        is_terminal=False,
        sort_order=2,
        rules={"allow_edit": False, "allow_test_run": True},
    )
    tr_locked = WorkflowState(
        id=uuid.uuid4(),
        workflow_id=tr_wf.id,
        name="Locked Plan",
        state_category="IN_PROGRESS",
        is_initial=True,
        is_terminal=False,
        sort_order=1,
        rules={"allow_edit": True, "allow_execution": False, "allow_case_changes": False},
    )
    iss_triage = WorkflowState(
        id=uuid.uuid4(),
        workflow_id=iss_wf.id,
        name="Triage",
        state_category="OPEN",
        is_initial=True,
        is_terminal=False,
        sort_order=1,
        rules={"allow_edit": False, "allow_time_log": False},
    )
    db_session.add_all([tc_draft, tc_approved, tr_locked, iss_triage])
    db_session.flush()

    priority = db_session.query(MasterDataOption).filter(
        MasterDataOption.tenant_id.is_(None), MasterDataOption.category == "PRIORITY"
    ).first()
    exec_type = db_session.query(MasterDataOption).filter(
        MasterDataOption.tenant_id.is_(None), MasterDataOption.category == "EXECUTION_TYPE"
    ).first()
    issue_type = db_session.query(MasterDataOption).filter(
        MasterDataOption.tenant_id.is_(None), MasterDataOption.category == "ISSUE_TYPE"
    ).first()

    suite = TestSuite(
        id=uuid.uuid4(),
        tenant_id=tid,
        project_id=project.id,
        name="Rules Suite",
        is_deleted=False,
    )
    db_session.add(suite)
    db_session.flush()

    tc_blocked = TestCase(
        id=uuid.uuid4(),
        tenant_id=tid,
        project_id=project.id,
        test_suite_id=suite.id,
        case_key="RL-TC-1",
        case_number=1,
        title="Draft Case",
        workflow_id=tc_wf.id,
        current_state_id=tc_draft.id,
        priority_id=priority.id,
        execution_type_id=exec_type.id,
        created_by_user_id=user.id,
        is_active=True,
        is_deleted=False,
    )
    tc_ready = TestCase(
        id=uuid.uuid4(),
        tenant_id=tid,
        project_id=project.id,
        test_suite_id=suite.id,
        case_key="RL-TC-2",
        case_number=2,
        title="Approved Case",
        workflow_id=tc_wf.id,
        current_state_id=tc_approved.id,
        priority_id=priority.id,
        execution_type_id=exec_type.id,
        created_by_user_id=user.id,
        is_active=True,
        is_deleted=False,
    )
    db_session.add_all([tc_blocked, tc_ready])
    db_session.commit()
    db_session.refresh(user)
    _ = user.role

    try:
        # 1. Draft case (allow_test_run=False) cannot be explicitly added to a Test Run
        with pytest.raises(HTTPException) as exc:
            TestRunService.create_test_run(
                db=db_session,
                data=TestRunCreate(
                    project_id=project.id,
                    name="Blocked Run",
                    test_case_ids=[tc_blocked.id],
                ),
                current_user=user,
                tenant_id=tid,
            )
        assert exc.value.status_code == 400
        assert "Draft" in exc.value.detail

        # 2. include_all_cases=True includes Approved case and excludes Draft case
        run = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(
                project_id=project.id,
                name="Eligible Run",
                include_all_cases=True,
            ),
            current_user=user,
            tenant_id=tid,
        )
        run_cases = TestRunService.list_run_cases(db_session, run.id, tid, current_user=user)
        assert [c.test_case_id for c in run_cases] == [tc_ready.id]

        # 3. TEST_RUN state with allow_case_changes=False blocks update_run_cases
        with pytest.raises(HTTPException) as case_exc:
            TestRunService.update_run_cases(db_session, run.id, [tc_ready.id], user, tid)
        assert case_exc.value.status_code == 400

        # 4. TEST_RUN state with allow_execution=False blocks create_result
        with pytest.raises(HTTPException) as exec_exc:
            TestExecutionResultService.create_result(
                db=db_session,
                test_run_id=run.id,
                data=TestExecutionResultCreate(test_case_id=tc_ready.id, status="PASSED"),
                current_user=user,
                tenant_id=tid,
            )
        assert exec_exc.value.status_code == 400

        # 5. ISSUE state with allow_edit=False and allow_time_log=False blocks update & time log
        issue = IssueService.create_issue(
            db=db_session,
            data=IssueCreate(
                project_id=project.id,
                issue_category=IssueCategory.ISSUE,
                title="Triage Issue",
                issue_type_id=issue_type.id,
                priority_id=priority.id,
            ),
            current_user=user,
            tenant_id=tid,
        )
        with pytest.raises(HTTPException) as iss_edit_exc:
            IssueService.update_issue(db_session, issue.id, IssueUpdate(title="New"), user, tid)
        assert iss_edit_exc.value.status_code == 400

        with pytest.raises(HTTPException) as tl_exc:
            TimeLogService.create_time_log(
                tenant_id=tid,
                user_id=user.id,
                data=TimeLogCreate(issue_id=issue.id, hours=1.0),
                db=db_session,
                current_user=user,
            )
        assert tl_exc.value.status_code == 400
    finally:
        from sqlalchemy import text
        db_session.rollback()
        db_session.execute(text("DELETE FROM time_logs WHERE tenant_id = :t"), {"t": str(tid)})
        db_session.execute(text("DELETE FROM issue_history WHERE tenant_id = :t"), {"t": str(tid)})
        db_session.execute(text("DELETE FROM issues WHERE tenant_id = :t"), {"t": str(tid)})
        db_session.execute(text("DELETE FROM test_execution_results WHERE tenant_id = :t"), {"t": str(tid)})
        db_session.execute(text("DELETE FROM test_run_cases WHERE tenant_id = :t"), {"t": str(tid)})
        db_session.execute(text("DELETE FROM test_runs WHERE tenant_id = :t"), {"t": str(tid)})
        db_session.execute(text("DELETE FROM test_cases WHERE tenant_id = :t"), {"t": str(tid)})
        db_session.execute(text("DELETE FROM test_suites WHERE tenant_id = :t"), {"t": str(tid)})
        db_session.execute(text("DELETE FROM project_members WHERE tenant_id = :t"), {"t": str(tid)})
        db_session.execute(text("DELETE FROM projects WHERE tenant_id = :t"), {"t": str(tid)})
        db_session.execute(text("UPDATE workflows SET is_active = false WHERE tenant_id = :t"), {"t": str(tid)})
        db_session.execute(text("DELETE FROM workflow_states WHERE workflow_id IN (SELECT id FROM workflows WHERE tenant_id = :t)"), {"t": str(tid)})
        db_session.execute(text("DELETE FROM workflows WHERE tenant_id = :t"), {"t": str(tid)})
        db_session.execute(text("DELETE FROM users WHERE tenant_id = :t"), {"t": str(tid)})
        db_session.execute(text("DELETE FROM roles WHERE tenant_id = :t"), {"t": str(tid)})
        db_session.execute(text("DELETE FROM tenants WHERE id = :t"), {"t": str(tid)})
        db_session.commit()
