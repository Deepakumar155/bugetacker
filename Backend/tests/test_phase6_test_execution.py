"""
Phase 6: Test Execution & Run Management Comprehensive Tests
Covers:
- TestRun CRUD, lifecycle, numbering, keys, environments
- TestRun workflow transitions & state management
- TestExecutionResult CRUD, multiple attempts preservation
- Status tracking (PASSED, FAILED, BLOCKED, SKIPPED, UNTESTED)
- Defect linking & cross-tenant / cross-project protection
- Run summary calculation (latest attempt per test case)
- Tenant isolation & RBAC authorization
- API endpoints (HTTP layer)
"""
import uuid
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from sqlalchemy import text

from app.main import app
from core.database import SessionLocal
from core.dependencies import get_current_user, get_current_tenant_id
from models.user import User
from models.role import Role
from models.tenant import Tenant
from models.project import ProjectStatus, Sprint, ProjectModule
from models.test_management import TestSuite, TestCase
from models.test_execution import TestRun, TestRunCase, TestExecutionResult
from models.workflow import Workflow, WorkflowState, WorkflowTransition
from models.master_data import MasterDataOption
from schemas.test_execution import (
    TestRunCreate,
    TestRunUpdate,
    TestRunTransitionRequest,
    TestExecutionResultCreate,
    TestExecutionResultUpdate,
)
from services.test_execution_service import (
    TestRunService,
    TestExecutionResultService,
)


# ==========================================
# Fixtures
# ==========================================

@pytest.fixture(scope="module")
def db_session():
    db = SessionLocal()
    yield db
    db.close()


@pytest.fixture(scope="module")
def test_tenant(db_session: Session):
    tenant = Tenant(
        id=uuid.uuid4(),
        tenant_name="Phase 6 QA Tenant",
        slug=f"p6-qa-{uuid.uuid4().hex[:8]}",
        is_active=True,
    )
    db_session.add(tenant)
    db_session.commit()
    db_session.refresh(tenant)
    yield tenant

    # Cleanup in reverse FK order
    db_session.rollback()
    db_session.query(TestExecutionResult).filter(TestExecutionResult.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.query(TestRunCase).filter(TestRunCase.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.query(TestRun).filter(TestRun.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.execute(text("DELETE FROM test_steps WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.query(TestCase).filter(TestCase.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.query(TestSuite).filter(TestSuite.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.execute(text("DELETE FROM issues WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.execute(text("DELETE FROM projects WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.execute(text("DELETE FROM project_statuses WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.query(User).filter(User.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.query(Role).filter(Role.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.delete(tenant)
    db_session.commit()


@pytest.fixture(scope="module")
def test_project(db_session: Session, test_tenant: Tenant):
    slug = f"QA6-{uuid.uuid4().hex[:6].upper()}"
    proj_id = uuid.uuid4()
    db_session.execute(
        text(
            "INSERT INTO projects (id, tenant_id, name, slug, description, settings, is_active, created_at, updated_at) "
            "VALUES (:id, :t, :name, :slug, 'Phase 6 Test Project', '{}'::jsonb, true, NOW(), NOW())"
        ),
        {"id": str(proj_id), "t": str(test_tenant.id), "name": f"Project {slug}", "slug": slug},
    )
    db_session.commit()
    return {"id": proj_id, "slug": slug}


@pytest.fixture(scope="module")
def roles_and_users(db_session: Session, test_tenant: Tenant):
    admin_role = Role(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        role_name="QA Run Admin",
        description="QA Run Manager",
        permissions={
            "admin": True,
            "test_runs:create": True,
            "test_runs:read": True,
            "test_runs:update": True,
            "test_runs:delete": True,
            "test_results:create": True,
            "test_results:read": True,
            "test_results:update": True,
        },
        is_active=True,
    )
    tester_role = Role(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        role_name="QA Run Tester",
        description="QA Tester",
        permissions={
            "test_runs:read": True,
            "test_results:read": True,
            "test_results:create": True,
            "test_results:update": True,
        },
        is_active=True,
    )
    other_role = Role(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        role_name="Guest Run",
        description="Guest Read Only",
        permissions={"test_runs:read": True},
        is_active=True,
    )
    db_session.add_all([admin_role, tester_role, other_role])
    db_session.commit()

    admin_user = User(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        email=f"qarun-admin-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy_hash",
        first_name="QA",
        last_name="Admin",
        role_id=admin_role.id,
        is_active=True,
        is_platform_admin=False,
    )
    tester_user = User(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        email=f"qarun-tester-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy_hash",
        first_name="QA",
        last_name="Tester",
        role_id=tester_role.id,
        is_active=True,
        is_platform_admin=False,
    )
    other_user = User(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        email=f"qarun-guest-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy_hash",
        first_name="Guest",
        last_name="User",
        role_id=other_role.id,
        is_active=True,
        is_platform_admin=False,
    )
    db_session.add_all([admin_user, tester_user, other_user])
    db_session.commit()
    db_session.refresh(admin_user)
    db_session.refresh(tester_user)
    db_session.refresh(other_user)

    # Secondary tenant for isolation tests
    foreign_tenant = Tenant(
        id=uuid.uuid4(),
        tenant_name="Foreign P6 Tenant",
        slug=f"foreign-p6-{uuid.uuid4().hex[:6]}",
        is_active=True,
    )
    db_session.add(foreign_tenant)
    db_session.commit()

    foreign_role = Role(
        id=uuid.uuid4(),
        tenant_id=foreign_tenant.id,
        role_name="Foreign Admin",
        permissions={"admin": True},
        is_active=True,
    )
    db_session.add(foreign_role)
    db_session.commit()

    foreign_user = User(
        id=uuid.uuid4(),
        tenant_id=foreign_tenant.id,
        email=f"foreign-user-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy_hash",
        first_name="Foreign",
        last_name="Admin",
        role_id=foreign_role.id,
        is_active=True,
        is_platform_admin=False,
    )
    db_session.add(foreign_user)
    db_session.commit()

    yield {
        "admin_role": admin_role,
        "tester_role": tester_role,
        "other_role": other_role,
        "admin_user": admin_user,
        "tester_user": tester_user,
        "other_user": other_user,
        "foreign_tenant": foreign_tenant,
        "foreign_user": foreign_user,
    }

    # Teardown secondary tenant
    db_session.rollback()
    db_session.query(User).filter(User.tenant_id == foreign_tenant.id).delete(synchronize_session=False)
    db_session.query(Role).filter(Role.tenant_id == foreign_tenant.id).delete(synchronize_session=False)
    db_session.delete(foreign_tenant)
    db_session.commit()


@pytest.fixture(scope="module")
def global_master_data(db_session: Session):
    mdos = db_session.query(MasterDataOption).filter(MasterDataOption.tenant_id.is_(None)).all()
    result = {}
    for m in mdos:
        result.setdefault(m.category, []).append(m)
    return result


@pytest.fixture(scope="module")
def tr_workflow(db_session: Session):
    wf = db_session.query(Workflow).filter(
        Workflow.tenant_id.is_(None),
        Workflow.entity_type == "TEST_RUN",
        Workflow.is_active.is_(True),
    ).first()
    assert wf is not None, "Global TEST_RUN workflow must exist"
    return wf


@pytest.fixture(scope="module")
def tc_workflow(db_session: Session):
    wf = db_session.query(Workflow).filter(
        Workflow.tenant_id.is_(None),
        Workflow.entity_type == "TEST_CASE",
        Workflow.is_active.is_(True),
    ).first()
    assert wf is not None, "Global TEST_CASE workflow must exist"
    return wf


# ==========================================
# Helpers
# ==========================================

def _make_client(user: User, tenant_id: uuid.UUID) -> TestClient:
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[get_current_tenant_id] = lambda: tenant_id
    return TestClient(app, raise_server_exceptions=True)


def _create_suite_and_case(db_session, test_tenant, test_project, admin_user, global_master_data, tc_workflow):
    suite = TestSuite(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        project_id=test_project["id"],
        name=f"Execution Suite {uuid.uuid4().hex[:6]}",
        is_deleted=False,
    )
    db_session.add(suite)
    db_session.flush()

    initial_state = db_session.execute(
        text("SELECT id FROM workflow_states WHERE workflow_id = :w AND is_initial = TRUE LIMIT 1"),
        {"w": str(tc_workflow.id)}
    ).fetchone()

    tc = TestCase(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        project_id=test_project["id"],
        test_suite_id=suite.id,
        case_key=f"{test_project['slug']}-TC-{uuid.uuid4().int % 9999}",
        case_number=uuid.uuid4().int % 999999,
        title=f"TC for execution {uuid.uuid4().hex[:6]}",
        priority_id=global_master_data["PRIORITY"][0].id,
        execution_type_id=global_master_data["EXECUTION_TYPE"][0].id,
        workflow_id=tc_workflow.id,
        current_state_id=initial_state[0],
        is_active=True,
        is_deleted=False,
        created_by_user_id=admin_user.id,
    )
    db_session.add(tc)
    db_session.commit()
    db_session.refresh(suite)
    db_session.refresh(tc)
    return suite, tc


# ==========================================
# Test Suites
# ==========================================

class TestRunLifecycle:

    def test_create_test_run_success(self, db_session, test_tenant, test_project, roles_and_users, tr_workflow):
        run = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(
                project_id=test_project["id"],
                name="Smoke Test Run",
                description="Verifies core features",
                environment="Staging",
            ),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        assert run.id is not None
        assert run.tenant_id == test_tenant.id
        assert run.project_id == test_project["id"]
        assert run.run_key.startswith(test_project["slug"])
        assert run.run_number >= 1
        assert run.current_state_id is not None
        assert run.workflow_id == tr_workflow.id
        assert run.is_deleted is False

    def test_sequential_run_numbers(self, db_session, test_tenant, test_project, roles_and_users):
        r1 = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(project_id=test_project["id"], name="Run A"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        r2 = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(project_id=test_project["id"], name="Run B"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        assert r2.run_number == r1.run_number + 1
        assert r2.run_key != r1.run_key

    def test_get_test_run_by_id(self, db_session, test_tenant, test_project, roles_and_users):
        run = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(project_id=test_project["id"], name="Fetch Run"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        fetched = TestRunService.get_test_run_by_id(db_session, run.id, tenant_id=test_tenant.id)
        assert fetched.id == run.id
        assert fetched.name == "Fetch Run"

    def test_list_test_runs(self, db_session, test_tenant, test_project, roles_and_users):
        runs, total = TestRunService.list_test_runs(
            db=db_session,
            tenant_id=test_tenant.id,
            project_id=test_project["id"],
        )
        assert total >= 2
        assert all(r.tenant_id == test_tenant.id for r in runs)

    def test_update_test_run(self, db_session, test_tenant, test_project, roles_and_users):
        run = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(project_id=test_project["id"], name="Update Me"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        updated = TestRunService.update_test_run(
            db=db_session,
            run_id=run.id,
            data=TestRunUpdate(name="Updated Run", environment="Production"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        assert updated.name == "Updated Run"
        assert updated.environment == "Production"

    def test_workflow_transition_advances_state(self, db_session, test_tenant, test_project, roles_and_users, tr_workflow):
        run = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(project_id=test_project["id"], name="Transition Run"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        initial_state_id = run.current_state_id

        trans_row = db_session.execute(
            text("SELECT id FROM workflow_transitions WHERE workflow_id = :w AND from_state_id = :s AND name = 'Start Run' LIMIT 1"),
            {"w": str(tr_workflow.id), "s": str(initial_state_id)}
        ).fetchone()
        assert trans_row, "Start Run transition not found"

        advanced = TestRunService.transition_test_run(
            db=db_session,
            run_id=run.id,
            data=TestRunTransitionRequest(transition_id=trans_row[0]),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        assert advanced.current_state_id != initial_state_id

    def test_invalid_transition_rejected(self, db_session, test_tenant, test_project, roles_and_users, tr_workflow):
        run = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(project_id=test_project["id"], name="Bad Transition Run"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        trans_row = db_session.execute(
            text("SELECT id FROM workflow_transitions WHERE workflow_id = :w AND from_state_id != :s LIMIT 1"),
            {"w": str(tr_workflow.id), "s": str(run.current_state_id)}
        ).fetchone()
        if trans_row:
            with pytest.raises(HTTPException) as exc:
                TestRunService.transition_test_run(
                    db=db_session,
                    run_id=run.id,
                    data=TestRunTransitionRequest(transition_id=trans_row[0]),
                    current_user=roles_and_users["admin_user"],
                    tenant_id=test_tenant.id,
                )
            assert exc.value.status_code == 400

    def test_soft_delete_test_run(self, db_session, test_tenant, test_project, roles_and_users):
        run = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(project_id=test_project["id"], name="Delete Me"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        TestRunService.soft_delete_test_run(db_session, run.id, roles_and_users["admin_user"], test_tenant.id)
        with pytest.raises(HTTPException) as exc:
            TestRunService.get_test_run_by_id(db_session, run.id, tenant_id=test_tenant.id)
        assert exc.value.status_code == 404


class TestExecutionResults:

    def test_record_execution_result(self, db_session, test_tenant, test_project, roles_and_users, global_master_data, tc_workflow):
        _, tc = _create_suite_and_case(db_session, test_tenant, test_project, roles_and_users["admin_user"], global_master_data, tc_workflow)
        run = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(project_id=test_project["id"], name="Exec Result Run"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        passed_opt = next(o for o in global_master_data["TEST_STATUS"] if o.code == "PASSED")
        result = TestExecutionResultService.create_result(
            db=db_session,
            test_run_id=run.id,
            data=TestExecutionResultCreate(
                test_case_id=tc.id,
                execution_status_id=passed_opt.id,
                notes="All assertions passed",
                actual_duration_sec=120,
            ),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        assert result.id is not None
        assert result.attempt_number == 1
        assert result.test_run_id == run.id
        assert result.test_case_id == tc.id
        assert result.tenant_id == test_tenant.id
        assert result.project_id == test_project["id"]
        assert result.executed_by_user_id == roles_and_users["admin_user"].id

    def test_multiple_attempts_preserved(self, db_session, test_tenant, test_project, roles_and_users, global_master_data, tc_workflow):
        _, tc = _create_suite_and_case(db_session, test_tenant, test_project, roles_and_users["admin_user"], global_master_data, tc_workflow)
        run = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(project_id=test_project["id"], name="Multi Attempt Run"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        failed_opt = next(o for o in global_master_data["TEST_STATUS"] if o.code == "FAILED")
        passed_opt = next(o for o in global_master_data["TEST_STATUS"] if o.code == "PASSED")

        r1 = TestExecutionResultService.create_result(
            db=db_session, test_run_id=run.id,
            data=TestExecutionResultCreate(
                test_case_id=tc.id,
                execution_status_id=failed_opt.id,
                notes="Attempt 1 failed",
            ),
            current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id,
        )
        r2 = TestExecutionResultService.create_result(
            db=db_session, test_run_id=run.id,
            data=TestExecutionResultCreate(
                test_case_id=tc.id,
                execution_status_id=passed_opt.id,
                notes="Attempt 2 passed",
            ),
            current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id,
        )
        assert r1.attempt_number == 1
        assert r2.attempt_number == 2
        items, total = TestExecutionResultService.list_results(
            db_session, run.id, test_tenant.id, test_case_id=tc.id
        )
        assert total == 2

    def test_all_execution_statuses_accepted(self, db_session, test_tenant, test_project, roles_and_users, global_master_data, tc_workflow):
        run = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(project_id=test_project["id"], name="All Statuses Run"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        for status_opt in global_master_data["TEST_STATUS"]:
            _, tc = _create_suite_and_case(db_session, test_tenant, test_project, roles_and_users["admin_user"], global_master_data, tc_workflow)
            result = TestExecutionResultService.create_result(
                db=db_session, test_run_id=run.id,
                data=TestExecutionResultCreate(
                    test_case_id=tc.id,
                    execution_status_id=status_opt.id,
                ),
                current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id,
            )
            assert result.execution_status_id == status_opt.id

    def test_defect_linking_valid_issue(self, db_session, test_tenant, test_project, roles_and_users, global_master_data, tc_workflow):
        issue_type = global_master_data["ISSUE_TYPE"][0]
        priority = global_master_data["PRIORITY"][0]
        wf_row = db_session.execute(
            text("SELECT id FROM workflows WHERE entity_type='ISSUE' AND is_active=TRUE AND tenant_id IS NULL LIMIT 1")
        ).fetchone()
        st_row = db_session.execute(
            text("SELECT id FROM workflow_states WHERE workflow_id=:w AND is_initial=TRUE LIMIT 1"),
            {"w": str(wf_row[0])}
        ).fetchone()
        issue_id = uuid.uuid4()
        db_session.execute(text("""
            INSERT INTO issues (id, tenant_id, project_id, issue_key, issue_number, title,
                issue_category, issue_type_id, priority_id, workflow_id, current_state_id, reporter_id)
            VALUES (:id, :t, :p, :key, :num, 'Defect Issue',
                'ISSUE', :it, :pr, :wf, :st, :rep)
        """), {
            "id": str(issue_id), "t": str(test_tenant.id), "p": str(test_project["id"]),
            "key": f"{test_project['slug']}-I-{uuid.uuid4().int % 999}",
            "num": uuid.uuid4().int % 999999,
            "it": str(issue_type.id), "pr": str(priority.id),
            "wf": str(wf_row[0]), "st": str(st_row[0]),
            "rep": str(roles_and_users["admin_user"].id),
        })
        db_session.commit()

        _, tc = _create_suite_and_case(db_session, test_tenant, test_project, roles_and_users["admin_user"], global_master_data, tc_workflow)
        run = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(project_id=test_project["id"], name="Defect Link Run"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        failed_opt = next(o for o in global_master_data["TEST_STATUS"] if o.code == "FAILED")
        result = TestExecutionResultService.create_result(
            db=db_session, test_run_id=run.id,
            data=TestExecutionResultCreate(
                test_case_id=tc.id,
                execution_status_id=failed_opt.id,
                defect_issue_id=issue_id,
                notes="Linked to defect",
            ),
            current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id,
        )
        assert result.defect_issue_id == issue_id

    def test_defect_cross_tenant_blocked(self, db_session, test_tenant, test_project, roles_and_users, global_master_data, tc_workflow):
        fake_issue_id = uuid.uuid4()
        _, tc = _create_suite_and_case(db_session, test_tenant, test_project, roles_and_users["admin_user"], global_master_data, tc_workflow)
        run = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(project_id=test_project["id"], name="Cross Tenant Defect Run"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        with pytest.raises(HTTPException) as exc:
            TestExecutionResultService.create_result(
                db=db_session, test_run_id=run.id,
                data=TestExecutionResultCreate(
                    test_case_id=tc.id,
                    execution_status_id=global_master_data["TEST_STATUS"][0].id,
                    defect_issue_id=fake_issue_id,
                ),
                current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id,
            )
        assert exc.value.status_code == 404

    def test_wrong_category_mdo_blocked(self, db_session, test_tenant, test_project, roles_and_users, global_master_data, tc_workflow):
        _, tc = _create_suite_and_case(db_session, test_tenant, test_project, roles_and_users["admin_user"], global_master_data, tc_workflow)
        run = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(project_id=test_project["id"], name="Wrong MDO Run"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        priority_opt = global_master_data["PRIORITY"][0]
        with pytest.raises(HTTPException) as exc:
            TestExecutionResultService.create_result(
                db=db_session, test_run_id=run.id,
                data=TestExecutionResultCreate(
                    test_case_id=tc.id,
                    execution_status_id=priority_opt.id,
                ),
                current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id,
            )
        assert exc.value.status_code == 400

    def test_run_summary_calculation(self, db_session, test_tenant, test_project, roles_and_users, global_master_data, tc_workflow):
        run = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(project_id=test_project["id"], name="Summary Calc Run"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        passed_opt = next(o for o in global_master_data["TEST_STATUS"] if o.code == "PASSED")
        failed_opt = next(o for o in global_master_data["TEST_STATUS"] if o.code == "FAILED")

        for _ in range(2):
            _, tc = _create_suite_and_case(db_session, test_tenant, test_project, roles_and_users["admin_user"], global_master_data, tc_workflow)
            TestExecutionResultService.create_result(
                db=db_session, test_run_id=run.id,
                data=TestExecutionResultCreate(test_case_id=tc.id, execution_status_id=passed_opt.id),
                current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id,
            )
        _, tc_fail = _create_suite_and_case(db_session, test_tenant, test_project, roles_and_users["admin_user"], global_master_data, tc_workflow)
        TestExecutionResultService.create_result(
            db=db_session, test_run_id=run.id,
            data=TestExecutionResultCreate(test_case_id=tc_fail.id, execution_status_id=failed_opt.id),
            current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id,
        )

        summary = TestRunService.get_run_summary(db_session, run.id, test_tenant.id)
        assert summary.total == 3
        assert summary.passed == 2
        assert summary.failed == 1

    def test_summary_uses_latest_attempt(self, db_session, test_tenant, test_project, roles_and_users, global_master_data, tc_workflow):
        passed_opt = next(o for o in global_master_data["TEST_STATUS"] if o.code == "PASSED")
        failed_opt = next(o for o in global_master_data["TEST_STATUS"] if o.code == "FAILED")
        run = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(project_id=test_project["id"], name="Latest Attempt Summary Run"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        _, tc = _create_suite_and_case(db_session, test_tenant, test_project, roles_and_users["admin_user"], global_master_data, tc_workflow)

        TestExecutionResultService.create_result(
            db=db_session, test_run_id=run.id,
            data=TestExecutionResultCreate(test_case_id=tc.id, execution_status_id=failed_opt.id),
            current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id,
        )
        TestExecutionResultService.create_result(
            db=db_session, test_run_id=run.id,
            data=TestExecutionResultCreate(test_case_id=tc.id, execution_status_id=passed_opt.id),
            current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id,
        )

        summary = TestRunService.get_run_summary(db_session, run.id, test_tenant.id)
        assert summary.total == 1
        assert summary.passed == 1
        assert summary.failed == 0


class TestRunIsolation:

    def test_cross_tenant_run_access_blocked(self, db_session, test_tenant, test_project, roles_and_users):
        run = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(project_id=test_project["id"], name="Isolated Run"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        with pytest.raises(HTTPException) as exc:
            TestRunService.get_test_run_by_id(
                db_session, run.id,
                tenant_id=roles_and_users["foreign_tenant"].id,
            )
        assert exc.value.status_code == 404

    def test_cross_tenant_project_blocked(self, db_session, test_tenant, test_project, roles_and_users):
        fake_project_id = uuid.uuid4()
        with pytest.raises(HTTPException) as exc:
            TestRunService.create_test_run(
                db=db_session,
                data=TestRunCreate(project_id=fake_project_id, name="Bad Project Run"),
                current_user=roles_and_users["admin_user"],
                tenant_id=test_tenant.id,
            )
        assert exc.value.status_code == 404


class TestRunAPI:

    def test_post_run_endpoint(self, db_session, test_tenant, test_project, roles_and_users):
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        response = client.post(
            "/api/v1/test-runs",
            json={"project_id": str(test_project["id"]), "name": "API Created Run"},
        )
        assert response.status_code == 201, response.text
        data = response.json()
        assert "id" in data
        assert data["run_key"].startswith(test_project["slug"])

    def test_get_run_endpoint(self, db_session, test_tenant, test_project, roles_and_users):
        run = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(project_id=test_project["id"], name="API Get Run"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        response = client.get(f"/api/v1/test-runs/{run.id}")
        assert response.status_code == 200, response.text
        assert response.json()["id"] == str(run.id)

    def test_list_runs_endpoint(self, db_session, test_tenant, test_project, roles_and_users):
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        response = client.get(f"/api/v1/test-runs?project_id={test_project['id']}")
        assert response.status_code == 200
        body = response.json()
        assert "total" in body
        assert body["total"] >= 1

    def test_put_run_endpoint(self, db_session, test_tenant, test_project, roles_and_users):
        run = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(project_id=test_project["id"], name="API Update Run"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        response = client.put(
            f"/api/v1/test-runs/{run.id}",
            json={"name": "Updated via API"},
        )
        assert response.status_code == 200
        assert response.json()["name"] == "Updated via API"

    def test_delete_run_endpoint(self, db_session, test_tenant, test_project, roles_and_users):
        run = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(project_id=test_project["id"], name="API Delete Run"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        response = client.delete(f"/api/v1/test-runs/{run.id}")
        assert response.status_code == 204

    def test_post_result_endpoint(self, db_session, test_tenant, test_project, roles_and_users, global_master_data, tc_workflow):
        _, tc = _create_suite_and_case(db_session, test_tenant, test_project, roles_and_users["admin_user"], global_master_data, tc_workflow)
        run = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(project_id=test_project["id"], name="API Result Run"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        response = client.post(
            f"/api/v1/test-runs/{run.id}/results",
            json={
                "test_case_id": str(tc.id),
                "execution_status_id": str(global_master_data["TEST_STATUS"][0].id),
                "notes": "API test",
            },
        )
        assert response.status_code == 201, response.text
        data = response.json()
        assert data["attempt_number"] == 1

    def test_get_results_endpoint(self, db_session, test_tenant, test_project, roles_and_users, global_master_data, tc_workflow):
        _, tc = _create_suite_and_case(db_session, test_tenant, test_project, roles_and_users["admin_user"], global_master_data, tc_workflow)
        run = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(project_id=test_project["id"], name="API List Results Run"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        TestExecutionResultService.create_result(
            db=db_session, test_run_id=run.id,
            data=TestExecutionResultCreate(test_case_id=tc.id, execution_status_id=global_master_data["TEST_STATUS"][0].id),
            current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id,
        )
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        response = client.get(f"/api/v1/test-runs/{run.id}/results")
        assert response.status_code == 200
        body = response.json()
        assert body["total"] >= 1

    def test_get_summary_endpoint(self, db_session, test_tenant, test_project, roles_and_users, global_master_data, tc_workflow):
        _, tc = _create_suite_and_case(db_session, test_tenant, test_project, roles_and_users["admin_user"], global_master_data, tc_workflow)
        run = TestRunService.create_test_run(
            db=db_session,
            data=TestRunCreate(project_id=test_project["id"], name="API Summary Run"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        TestExecutionResultService.create_result(
            db=db_session, test_run_id=run.id,
            data=TestExecutionResultCreate(test_case_id=tc.id, execution_status_id=global_master_data["TEST_STATUS"][0].id),
            current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id,
        )
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        response = client.get(f"/api/v1/test-runs/{run.id}/summary")
        assert response.status_code == 200
        body = response.json()
        assert "total" in body
        assert body["total"] >= 1

    def test_unauthenticated_request_rejected(self):
        app.dependency_overrides.clear()
        client = TestClient(app, raise_server_exceptions=False)
        res = client.get("/api/v1/test-runs")
        assert res.status_code in (401, 403, 422)


class TestScopedTestRun:

    def _ensure_project_status(self, db_session: Session, tenant_id: uuid.UUID):
        st = db_session.query(ProjectStatus).first()
        if st:
            return st
        st = ProjectStatus(id=uuid.uuid4(), tenant_id=tenant_id, name="Active", is_active=True)
        db_session.add(st)
        db_session.commit()
        return st

    def _create_sprint_and_module(self, db_session: Session, test_tenant, test_project, admin_user):
        from datetime import date
        ps = self._ensure_project_status(db_session, test_tenant.id)
        sp = Sprint(
            id=uuid.uuid4(),
            project_id=test_project["id"],
            sprint_name=f"Sprint {uuid.uuid4().hex[:6]}",
            start_date=date(2026, 1, 1),
            end_date=date(2026, 1, 14),
            status_id=ps.id,
            created_by=admin_user.id,
        )
        db_session.add(sp)
        db_session.flush()
        mod = ProjectModule(
            id=uuid.uuid4(),
            project_id=test_project["id"],
            sprint_id=sp.id,
            module_name=f"Module {uuid.uuid4().hex[:6]}",
            status_id=ps.id,
            created_by=admin_user.id,
        )
        db_session.add(mod)
        db_session.commit()
        return sp, mod

    def test_scoped_run_with_sprint_module_and_custom_cases(
        self, db_session, test_tenant, test_project, roles_and_users, global_master_data, tc_workflow
    ):
        admin_user = roles_and_users["admin_user"]
        sp, mod = self._create_sprint_and_module(db_session, test_tenant, test_project, admin_user)
        _, tc1 = _create_suite_and_case(db_session, test_tenant, test_project, admin_user, global_master_data, tc_workflow)
        _, tc2 = _create_suite_and_case(db_session, test_tenant, test_project, admin_user, global_master_data, tc_workflow)
        _, tc3 = _create_suite_and_case(db_session, test_tenant, test_project, admin_user, global_master_data, tc_workflow)

        client = _make_client(admin_user, test_tenant.id)
        res = client.post(
            "/api/v1/test-runs",
            json={
                "project_id": str(test_project["id"]),
                "name": "Scoped Custom Run",
                "sprint_id": str(sp.id),
                "project_module_id": str(mod.id),
                "test_case_ids": [str(tc1.id), str(tc2.id)],
                "include_all_cases": False,
            },
        )
        assert res.status_code == 201, res.text
        body = res.json()
        assert body["sprint_id"] == str(sp.id)
        assert body["sprint_name"] == sp.sprint_name
        assert body["project_module_id"] == str(mod.id)
        assert body["module_name"] == mod.module_name
        assert body["selected_case_count"] == 2
        assert body["summary"]["total"] == 2
        assert body["summary"]["not_run"] == 2

        cases_res = client.get(f"/api/v1/test-runs/{body['id']}/cases")
        assert cases_res.status_code == 200, cases_res.text
        cases = cases_res.json()
        assert [c["test_case_id"] for c in cases] == [str(tc1.id), str(tc2.id)]
        assert str(tc3.id) not in [c["test_case_id"] for c in cases]

    def test_scoped_run_validation_rejects_foreign_scope_and_cases(
        self, db_session, test_tenant, test_project, roles_and_users, global_master_data, tc_workflow
    ):
        admin_user = roles_and_users["admin_user"]
        client = _make_client(admin_user, test_tenant.id)

        # Create a second project inside test_tenant with its own case
        slug2 = f"OTHER-{uuid.uuid4().hex[:5].upper()}"
        proj2_id = uuid.uuid4()
        db_session.execute(
            text(
                "INSERT INTO projects (id, tenant_id, name, slug, description, settings, is_active, created_at, updated_at) "
                "VALUES (:id, :t, :name, :slug, 'Second Project', '{}'::jsonb, true, NOW(), NOW())"
            ),
            {"id": str(proj2_id), "t": str(test_tenant.id), "name": f"Proj {slug2}", "slug": slug2},
        )
        db_session.commit()
        _, foreign_proj_tc = _create_suite_and_case(
            db_session, test_tenant, {"id": proj2_id, "slug": slug2}, admin_user, global_master_data, tc_workflow
        )

        # Foreign project test_case_id rejected
        res_bad_case = client.post(
            "/api/v1/test-runs",
            json={
                "project_id": str(test_project["id"]),
                "name": "Bad Case Run",
                "test_case_ids": [str(foreign_proj_tc.id)],
            },
        )
        assert res_bad_case.status_code == 400

        # Non-existent sprint_id rejected
        res_bad_sprint = client.post(
            "/api/v1/test-runs",
            json={
                "project_id": str(test_project["id"]),
                "name": "Bad Sprint Run",
                "sprint_id": str(uuid.uuid4()),
            },
        )
        assert res_bad_sprint.status_code == 400

        # Both sprint_id and milestone_id rejected
        sp, _ = self._create_sprint_and_module(db_session, test_tenant, test_project, admin_user)
        res_both = client.post(
            "/api/v1/test-runs",
            json={
                "project_id": str(test_project["id"]),
                "name": "Both Sprint And MS",
                "sprint_id": str(sp.id),
                "milestone_id": str(uuid.uuid4()),
            },
        )
        assert res_both.status_code == 400

    def test_include_all_cases_snapshots_project_cases(
        self, db_session, test_tenant, test_project, roles_and_users, global_master_data, tc_workflow
    ):
        admin_user = roles_and_users["admin_user"]
        _, tc_new = _create_suite_and_case(db_session, test_tenant, test_project, admin_user, global_master_data, tc_workflow)

        client = _make_client(admin_user, test_tenant.id)
        res = client.post(
            "/api/v1/test-runs",
            json={
                "project_id": str(test_project["id"]),
                "name": "Snapshot All Cases Run",
                "include_all_cases": True,
            },
        )
        assert res.status_code == 201, res.text
        run_id = res.json()["id"]

        cases_res = client.get(f"/api/v1/test-runs/{run_id}/cases")
        assert cases_res.status_code == 200
        returned_ids = {c["test_case_id"] for c in cases_res.json()}
        assert str(tc_new.id) in returned_ids
        assert res.json()["selected_case_count"] == len(returned_ids)

    def test_update_run_cases_and_executed_guard(
        self, db_session, test_tenant, test_project, roles_and_users, global_master_data, tc_workflow
    ):
        admin_user = roles_and_users["admin_user"]
        _, tc1 = _create_suite_and_case(db_session, test_tenant, test_project, admin_user, global_master_data, tc_workflow)
        _, tc2 = _create_suite_and_case(db_session, test_tenant, test_project, admin_user, global_master_data, tc_workflow)
        _, tc3 = _create_suite_and_case(db_session, test_tenant, test_project, admin_user, global_master_data, tc_workflow)

        client = _make_client(admin_user, test_tenant.id)
        res = client.post(
            "/api/v1/test-runs",
            json={
                "project_id": str(test_project["id"]),
                "name": "Mutable Cases Run",
                "test_case_ids": [str(tc1.id), str(tc2.id)],
            },
        )
        assert res.status_code == 201
        run_id = res.json()["id"]

        # Swap tc2 -> tc3 before any execution
        put_res = client.put(
            f"/api/v1/test-runs/{run_id}/cases",
            json={"test_case_ids": [str(tc1.id), str(tc3.id)]},
        )
        assert put_res.status_code == 200, put_res.text
        assert [c["test_case_id"] for c in put_res.json()] == [str(tc1.id), str(tc3.id)]

        # Execute tc1
        passed_opt = next(o for o in global_master_data["TEST_STATUS"] if o.code == "PASSED")
        exec_res = client.post(
            f"/api/v1/test-runs/{run_id}/results",
            json={"test_case_id": str(tc1.id), "execution_status_id": str(passed_opt.id)},
        )
        assert exec_res.status_code == 201

        # Verify summary reflects 1 passed + 1 not_run = 2 total
        summary_res = client.get(f"/api/v1/test-runs/{run_id}/summary")
        assert summary_res.status_code == 200
        assert summary_res.json()["passed"] == 1
        assert summary_res.json()["not_run"] == 1
        assert summary_res.json()["total"] == 2

        # Removing executed tc1 must return 400
        bad_put = client.put(
            f"/api/v1/test-runs/{run_id}/cases",
            json={"test_case_ids": [str(tc3.id)]},
        )
        assert bad_put.status_code == 400
        assert "already have execution results" in bad_put.json()["detail"]

    def test_list_runs_filtered_by_sprint_and_module(
        self, db_session, test_tenant, test_project, roles_and_users
    ):
        admin_user = roles_and_users["admin_user"]
        sp1, mod1 = self._create_sprint_and_module(db_session, test_tenant, test_project, admin_user)
        sp2, mod2 = self._create_sprint_and_module(db_session, test_tenant, test_project, admin_user)

        client = _make_client(admin_user, test_tenant.id)
        r1 = client.post(
            "/api/v1/test-runs",
            json={
                "project_id": str(test_project["id"]),
                "name": "Filter Match Run",
                "sprint_id": str(sp1.id),
                "project_module_id": str(mod1.id),
            },
        )
        assert r1.status_code == 201
        r2 = client.post(
            "/api/v1/test-runs",
            json={
                "project_id": str(test_project["id"]),
                "name": "Filter Other Run",
                "sprint_id": str(sp2.id),
                "project_module_id": str(mod2.id),
            },
        )
        assert r2.status_code == 201

        list_res = client.get(
            f"/api/v1/test-runs?project_id={test_project['id']}&sprint_id={sp1.id}&project_module_id={mod1.id}"
        )
        assert list_res.status_code == 200
        ids = [item["id"] for item in list_res.json()["items"]]
        assert r1.json()["id"] in ids
        assert r2.json()["id"] not in ids
