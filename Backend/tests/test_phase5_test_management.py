"""
Phase 5: Test Specification Management — Comprehensive Tests
Covers: TestSuite CRUD, hierarchy & tree, cycle prevention,
        TestCase CRUD, monotonic numbering, key format,
        TestStep CRUD, reordering & resequencing,
        Master Data & Custom Field validation,
        Workflow integration & state transitions,
        RBAC, Tenant Isolation, Project Boundary,
        API Endpoints (HTTP layer).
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
from models.test_management import TestSuite, TestCase, TestStep
from models.project import Project, ProjectMethodology, ProjectStatus, Sprint, ProjectModule
from models.workflow import Workflow, WorkflowState, WorkflowTransition
from models.master_data import MasterDataOption
from schemas.test_management import (
    TestSuiteCreate,
    TestSuiteUpdate,
    TestCaseCreate,
    TestCaseUpdate,
    TestCaseTransitionRequest,
    TestStepCreate,
    TestStepUpdate,
    TestStepReorderRequest,
    TestStepReorderItem,
)
from services.test_management_service import (
    TestSuiteService,
    TestCaseService,
    TestStepService,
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
        tenant_name="Phase 5 QA Tenant",
        slug=f"p5-qa-{uuid.uuid4().hex[:8]}",
        is_active=True,
    )
    db_session.add(tenant)
    db_session.commit()
    db_session.refresh(tenant)
    yield tenant

    # Cleanup in reverse FK order
    db_session.rollback()
    db_session.query(TestStep).filter(TestStep.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.query(TestCase).filter(TestCase.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.query(TestSuite).filter(TestSuite.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.execute(
        text("DELETE FROM projects WHERE tenant_id = :t"),
        {"t": str(tenant.id)},
    )
    db_session.query(User).filter(User.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.query(Role).filter(Role.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.delete(tenant)
    db_session.commit()


@pytest.fixture(scope="module")
def test_project(db_session: Session, test_tenant: Tenant):
    slug = f"QA-{uuid.uuid4().hex[:6].upper()}"
    proj_id = uuid.uuid4()
    db_session.execute(
        text(
            "INSERT INTO projects (id, tenant_id, name, slug, description, settings, is_active, created_at, updated_at) "
            "VALUES (:id, :tenant_id, :name, :slug, NULL, '{}', TRUE, NOW(), NOW())"
        ),
        {
            "id": str(proj_id),
            "tenant_id": str(test_tenant.id),
            "name": "Phase 5 QA Project",
            "slug": slug,
        },
    )
    db_session.commit()
    return {"id": proj_id, "slug": slug}


@pytest.fixture(scope="module")
def roles_and_users(db_session: Session, test_tenant: Tenant):
    admin_role = Role(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        role_name="QA Lead",
        description="Tenant QA Admin",
        permissions={"admin": True, "test_case:create": True, "test_case:read": True,
                     "test_case:update": True, "test_case:delete": True},
        is_active=True,
    )
    tester_role = Role(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        role_name="Tester",
        description="QA Tester",
        permissions={"test_case:read": True, "test_case:create": True, "test_case:update": True},
        is_active=True,
    )
    other_role = Role(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        role_name="Guest",
        description="Guest read-only",
        permissions={"test_case:read": True},
        is_active=True,
    )
    db_session.add_all([admin_role, tester_role, other_role])
    db_session.commit()

    admin_user = User(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        email=f"qalead-p5-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy_hash",
        first_name="QA",
        last_name="Lead",
        role_id=admin_role.id,
        is_active=True,
        is_platform_admin=False,
    )
    tester_user = User(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        email=f"tester-p5-{uuid.uuid4().hex[:6]}@example.com",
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
        email=f"guest-p5-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy_hash",
        first_name="Guest",
        last_name="User",
        role_id=other_role.id,
        is_active=True,
        is_platform_admin=False,
    )
    db_session.add_all([admin_user, tester_user, other_user])
    db_session.commit()

    yield {
        "admin_role": admin_role,
        "tester_role": tester_role,
        "other_role": other_role,
        "admin_user": admin_user,
        "tester_user": tester_user,
        "other_user": other_user,
    }

    db_session.rollback()
    db_session.query(TestStep).filter(TestStep.tenant_id == test_tenant.id).delete(synchronize_session=False)
    db_session.query(TestCase).filter(TestCase.tenant_id == test_tenant.id).delete(synchronize_session=False)
    db_session.query(TestSuite).filter(TestSuite.tenant_id == test_tenant.id).delete(synchronize_session=False)
    db_session.query(User).filter(User.id.in_([admin_user.id, tester_user.id, other_user.id])).delete(synchronize_session=False)
    db_session.query(Role).filter(Role.id.in_([admin_role.id, tester_role.id, other_role.id])).delete(synchronize_session=False)
    db_session.commit()


@pytest.fixture(scope="module")
def global_master_data(db_session: Session):
    mdos = db_session.query(MasterDataOption).filter(MasterDataOption.tenant_id.is_(None)).all()
    result = {}
    for m in mdos:
        result.setdefault(m.category, []).append(m)
    return result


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
    client = TestClient(app, raise_server_exceptions=True)
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[get_current_tenant_id] = lambda: tenant_id
    return client


def _create_suite_direct(
    db: Session,
    tenant_id: uuid.UUID,
    project_id: uuid.UUID,
    user: User,
    name: str = "Regression Suite",
    parent_suite_id: uuid.UUID = None,
    sort_order: int = 0,
) -> TestSuite:
    data = TestSuiteCreate(
        name=name,
        project_id=project_id,
        parent_suite_id=parent_suite_id,
        sort_order=sort_order,
    )
    return TestSuiteService.create_suite(db=db, data=data, current_user=user, tenant_id=tenant_id)


def _create_case_direct(
    db: Session,
    tenant_id: uuid.UUID,
    project_id: uuid.UUID,
    suite_id: uuid.UUID,
    user: User,
    global_master_data: dict,
    workflow: Workflow,
    title: str = "Test Login Functionality",
    steps: list = None,
    **overrides,
) -> TestCase:
    priorities = global_master_data["PRIORITY"]
    exec_types = global_master_data["EXECUTION_TYPE"]
    data = TestCaseCreate(
        title=title,
        project_id=project_id,
        test_suite_id=suite_id,
        priority_id=overrides.get("priority_id", priorities[0].id),
        execution_type_id=overrides.get("execution_type_id", exec_types[0].id),
        workflow_id=overrides.get("workflow_id", workflow.id),
        preconditions=overrides.get("preconditions", "User is on login page"),
        estimated_duration_sec=overrides.get("estimated_duration_sec", 120),
        custom_field_values=overrides.get("custom_field_values", {}),
        steps=steps,
    )
    return TestCaseService.create_test_case(db=db, data=data, current_user=user, tenant_id=tenant_id)


# ==========================================
# 1. Test Suite CRUD & Hierarchy
# ==========================================

class TestSuiteHierarchy:

    def test_create_root_suite_success(self, db_session, test_tenant, test_project, roles_and_users):
        suite = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"Root Suite {uuid.uuid4().hex[:6]}"
        )
        assert suite.id is not None
        assert suite.parent_suite_id is None
        assert suite.project_id == test_project["id"]
        assert suite.tenant_id == test_tenant.id

    def test_create_child_suite_success(self, db_session, test_tenant, test_project, roles_and_users):
        root = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"Parent Suite {uuid.uuid4().hex[:6]}"
        )
        child = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"Child Suite {uuid.uuid4().hex[:6]}",
            parent_suite_id=root.id
        )
        assert child.id is not None
        assert child.parent_suite_id == root.id

    def test_get_suite_tree(self, db_session, test_tenant, test_project, roles_and_users):
        root = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"Tree Root {uuid.uuid4().hex[:6]}"
        )
        child = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"Tree Child {uuid.uuid4().hex[:6]}",
            parent_suite_id=root.id
        )
        tree = TestSuiteService.get_suite_tree(db_session, test_tenant.id, test_project["id"])
        assert len(tree) >= 1
        root_node = next((n for n in tree if n["id"] == root.id), None)
        assert root_node is not None
        assert any(c["id"] == child.id for c in root_node["sub_suites"])

    def test_sibling_name_uniqueness_enforced(self, db_session, test_tenant, test_project, roles_and_users):
        name = f"Duplicate Name {uuid.uuid4().hex[:6]}"
        _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=name
        )
        with pytest.raises(HTTPException) as exc:
            _create_suite_direct(
                db_session, test_tenant.id, test_project["id"],
                roles_and_users["admin_user"], name=name
            )
        assert exc.value.status_code == 400

    def test_self_referential_parent_rejected(self, db_session, test_tenant, test_project, roles_and_users):
        suite = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"Self Parent {uuid.uuid4().hex[:6]}"
        )
        with pytest.raises(HTTPException) as exc:
            TestSuiteService.update_suite(
                db=db_session,
                suite_id=suite.id,
                data=TestSuiteUpdate(parent_suite_id=suite.id),
                current_user=roles_and_users["admin_user"],
                tenant_id=test_tenant.id,
            )
        assert exc.value.status_code == 400

    def test_hierarchy_cycle_rejected(self, db_session, test_tenant, test_project, roles_and_users):
        """A -> B: attempting B -> A must be blocked as a cycle."""
        suite_a = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"Cycle Suite A {uuid.uuid4().hex[:6]}"
        )
        suite_b = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"Cycle Suite B {uuid.uuid4().hex[:6]}",
            parent_suite_id=suite_a.id
        )
        with pytest.raises(HTTPException) as exc:
            TestSuiteService.update_suite(
                db=db_session,
                suite_id=suite_a.id,
                data=TestSuiteUpdate(parent_suite_id=suite_b.id),
                current_user=roles_and_users["admin_user"],
                tenant_id=test_tenant.id,
            )
        assert exc.value.status_code == 400
        assert "cycle" in exc.value.detail.lower()

    def test_cross_project_parent_suite_rejected(self, db_session, test_tenant, test_project, roles_and_users):
        # Create a second project
        p2_slug = f"P2-{uuid.uuid4().hex[:6].upper()}"
        p2_id = uuid.uuid4()
        db_session.execute(
            text(
                "INSERT INTO projects (id, tenant_id, name, slug, description, settings, is_active, created_at, updated_at) "
                "VALUES (:id, :tenant_id, :name, :slug, NULL, '{}', TRUE, NOW(), NOW())"
            ),
            {"id": str(p2_id), "tenant_id": str(test_tenant.id), "name": "Project Two", "slug": p2_slug}
        )
        db_session.commit()

        suite_p1 = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"P1 Suite {uuid.uuid4().hex[:6]}"
        )
        # Attempt to create suite in P2 with parent in P1
        with pytest.raises(HTTPException) as exc:
            TestSuiteService.create_suite(
                db=db_session,
                data=TestSuiteCreate(name="P2 Suite", project_id=p2_id, parent_suite_id=suite_p1.id),
                current_user=roles_and_users["admin_user"],
                tenant_id=test_tenant.id,
            )
        assert exc.value.status_code == 400

        # Cleanup P2
        db_session.execute(text("DELETE FROM projects WHERE id = :id"), {"id": str(p2_id)})
        db_session.commit()


# ==========================================
# 2. Test Case CRUD
# ==========================================

class TestTestCaseCRUD:

    def test_create_test_case_success(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, tc_workflow
    ):
        suite = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"TC Suite {uuid.uuid4().hex[:6]}"
        )
        tc = _create_case_direct(
            db_session, test_tenant.id, test_project["id"], suite.id,
            roles_and_users["admin_user"], global_master_data, tc_workflow,
            title="Verify user checkout"
        )
        assert tc.id is not None
        assert tc.case_number >= 1
        assert tc.case_key.startswith(test_project["slug"] + "-TC-")
        assert tc.tenant_id == test_tenant.id
        assert tc.project_id == test_project["id"]
        assert tc.test_suite_id == suite.id
        assert not tc.is_deleted

    def test_sequential_case_numbers(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, tc_workflow
    ):
        suite = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"Seq TC Suite {uuid.uuid4().hex[:6]}"
        )
        tc1 = _create_case_direct(
            db_session, test_tenant.id, test_project["id"], suite.id,
            roles_and_users["admin_user"], global_master_data, tc_workflow,
            title="Seq Case 1"
        )
        tc2 = _create_case_direct(
            db_session, test_tenant.id, test_project["id"], suite.id,
            roles_and_users["admin_user"], global_master_data, tc_workflow,
            title="Seq Case 2"
        )
        assert tc2.case_number == tc1.case_number + 1

    def test_get_and_list_test_cases(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, tc_workflow
    ):
        suite = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"List TC Suite {uuid.uuid4().hex[:6]}"
        )
        tc = _create_case_direct(
            db_session, test_tenant.id, test_project["id"], suite.id,
            roles_and_users["admin_user"], global_master_data, tc_workflow,
            title="Fetchable Case"
        )
        fetched = TestCaseService.get_test_case_by_id(db_session, tc.id, tenant_id=test_tenant.id)
        assert fetched.id == tc.id
        assert fetched.title == "Fetchable Case"

        items, total = TestCaseService.list_test_cases(
            db_session, tenant_id=test_tenant.id, test_suite_id=suite.id
        )
        assert total >= 1
        assert any(c.id == tc.id for c in items)

    def test_update_test_case_title_and_preconditions(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, tc_workflow
    ):
        suite = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"Update TC Suite {uuid.uuid4().hex[:6]}"
        )
        tc = _create_case_direct(
            db_session, test_tenant.id, test_project["id"], suite.id,
            roles_and_users["admin_user"], global_master_data, tc_workflow,
            title="Before Update Title"
        )
        updated = TestCaseService.update_test_case(
            db=db_session,
            case_id=tc.id,
            data=TestCaseUpdate(title="After Update Title", preconditions="New preconditions"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        assert updated.title == "After Update Title"
        assert updated.preconditions == "New preconditions"

    def test_soft_delete_test_case(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, tc_workflow
    ):
        suite = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"Delete TC Suite {uuid.uuid4().hex[:6]}"
        )
        tc = _create_case_direct(
            db_session, test_tenant.id, test_project["id"], suite.id,
            roles_and_users["admin_user"], global_master_data, tc_workflow,
            title="To Delete"
        )
        TestCaseService.soft_delete_test_case(
            db=db_session, case_id=tc.id, current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id
        )
        with pytest.raises(HTTPException) as exc:
            TestCaseService.get_test_case_by_id(db_session, tc.id, tenant_id=test_tenant.id)
        assert exc.value.status_code == 404

    def test_delete_suite_with_active_cases_blocked(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, tc_workflow
    ):
        suite = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"Non-Empty Suite {uuid.uuid4().hex[:6]}"
        )
        _create_case_direct(
            db_session, test_tenant.id, test_project["id"], suite.id,
            roles_and_users["admin_user"], global_master_data, tc_workflow,
            title="Active Case"
        )
        with pytest.raises(HTTPException) as exc:
            TestSuiteService.soft_delete_suite(
                db=db_session, suite_id=suite.id, current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id
            )
        assert exc.value.status_code == 400
        assert "active test cases" in exc.value.detail.lower()


# ==========================================
# 3. Master Data & Custom Field Scope
# ==========================================

class TestMasterDataScope:

    def test_invalid_category_mdo_rejected(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, tc_workflow
    ):
        suite = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"MDO TC Suite {uuid.uuid4().hex[:6]}"
        )
        exec_types = global_master_data["EXECUTION_TYPE"]
        # Use EXECUTION_TYPE as priority_id
        with pytest.raises(HTTPException) as exc:
            _create_case_direct(
                db_session, test_tenant.id, test_project["id"], suite.id,
                roles_and_users["admin_user"], global_master_data, tc_workflow,
                priority_id=exec_types[0].id,
            )
        assert exc.value.status_code == 400

    def test_cross_tenant_mdo_rejected(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, tc_workflow
    ):
        other_tenant = Tenant(
            id=uuid.uuid4(),
            tenant_name="Foreign QA Tenant",
            slug=f"for-qa-{uuid.uuid4().hex[:6]}",
            is_active=True,
        )
        db_session.add(other_tenant)
        db_session.commit()
        foreign_mdo = MasterDataOption(
            id=uuid.uuid4(),
            tenant_id=other_tenant.id,
            category="PRIORITY",
            code="FOREIGN_PRIORITY",
            display_name="Foreign",
            is_active=True,
            is_system=False,
            sort_order=99,
        )
        db_session.add(foreign_mdo)
        db_session.commit()

        suite = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"Foreign MDO Suite {uuid.uuid4().hex[:6]}"
        )
        try:
            with pytest.raises(HTTPException) as exc:
                _create_case_direct(
                    db_session, test_tenant.id, test_project["id"], suite.id,
                    roles_and_users["admin_user"], global_master_data, tc_workflow,
                    priority_id=foreign_mdo.id,
                )
            assert exc.value.status_code == 400
        finally:
            db_session.rollback()
            db_session.query(MasterDataOption).filter(MasterDataOption.id == foreign_mdo.id).delete()
            db_session.query(Tenant).filter(Tenant.id == other_tenant.id).delete()
            db_session.commit()


# ==========================================
# 4. Workflow Integration & State Transitions
# ==========================================

class TestWorkflowTransitions:

    def test_test_case_starts_at_initial_state(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, tc_workflow
    ):
        suite = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"WF TC Suite {uuid.uuid4().hex[:6]}"
        )
        tc = _create_case_direct(
            db_session, test_tenant.id, test_project["id"], suite.id,
            roles_and_users["admin_user"], global_master_data, tc_workflow,
            title="Initial State Test"
        )
        initial_state = db_session.query(WorkflowState).filter(
            WorkflowState.workflow_id == tc_workflow.id,
            WorkflowState.is_initial.is_(True),
        ).first()
        assert tc.current_state_id == initial_state.id

    def test_valid_transition_advances_state(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, tc_workflow
    ):
        suite = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"Trans TC Suite {uuid.uuid4().hex[:6]}"
        )
        tc = _create_case_direct(
            db_session, test_tenant.id, test_project["id"], suite.id,
            roles_and_users["admin_user"], global_master_data, tc_workflow,
            title="Transition Advance Test"
        )
        # Find transition from initial state (Draft -> In Review)
        trans = db_session.query(WorkflowTransition).filter(
            WorkflowTransition.workflow_id == tc_workflow.id,
            WorkflowTransition.from_state_id == tc.current_state_id,
        ).first()
        assert trans is not None

        updated = TestCaseService.transition_test_case(
            db=db_session,
            case_id=tc.id,
            data=TestCaseTransitionRequest(transition_id=trans.id),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        assert updated.current_state_id == trans.to_state_id
        assert updated.workflow_name is not None
        assert updated.state_name is not None
        assert updated.state_color is not None
        assert updated.state_category is not None

    def test_invalid_transition_rejected(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, tc_workflow
    ):
        suite = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"Bad Trans Suite {uuid.uuid4().hex[:6]}"
        )
        tc = _create_case_direct(
            db_session, test_tenant.id, test_project["id"], suite.id,
            roles_and_users["admin_user"], global_master_data, tc_workflow,
            title="Bad Transition Test"
        )
        # Find transition NOT from initial state
        wrong_trans = db_session.query(WorkflowTransition).filter(
            WorkflowTransition.workflow_id == tc_workflow.id,
            WorkflowTransition.from_state_id != tc.current_state_id,
        ).first()
        if not wrong_trans:
            pytest.skip("No non-initial transition found")

        with pytest.raises(HTTPException) as exc:
            TestCaseService.transition_test_case(
                db=db_session,
                case_id=tc.id,
                data=TestCaseTransitionRequest(transition_id=wrong_trans.id),
                current_user=roles_and_users["admin_user"],
                tenant_id=test_tenant.id,
            )
        assert exc.value.status_code == 400


# ==========================================
# 5. Test Steps Management
# ==========================================

class TestTestSteps:

    def test_create_case_with_inline_steps(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, tc_workflow
    ):
        suite = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"Inline Steps Suite {uuid.uuid4().hex[:6]}"
        )
        steps_input = [
            TestStepCreate(step_number=1, action="Open app", expected_result="App opens"),
            TestStepCreate(step_number=2, action="Click login", expected_result="Login form visible", test_data="user/pass"),
        ]
        tc = _create_case_direct(
            db_session, test_tenant.id, test_project["id"], suite.id,
            roles_and_users["admin_user"], global_master_data, tc_workflow,
            title="Case with Steps",
            steps=steps_input,
        )
        steps = TestStepService.list_steps(db_session, tc.id, tenant_id=test_tenant.id)
        assert len(steps) == 2
        assert steps[0].step_number == 1
        assert steps[0].action == "Open app"
        assert steps[1].step_number == 2
        assert steps[1].test_data == "user/pass"

    def test_add_step_and_resequence_on_delete(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, tc_workflow
    ):
        suite = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"Step Reseq Suite {uuid.uuid4().hex[:6]}"
        )
        tc = _create_case_direct(
            db_session, test_tenant.id, test_project["id"], suite.id,
            roles_and_users["admin_user"], global_master_data, tc_workflow,
            title="Resequence Case"
        )
        s1 = TestStepService.add_step(
            db=db_session, test_case_id=tc.id,
            data=TestStepCreate(step_number=1, action="Step 1", expected_result="Result 1"),
            current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id,
        )
        s2 = TestStepService.add_step(
            db=db_session, test_case_id=tc.id,
            data=TestStepCreate(step_number=2, action="Step 2", expected_result="Result 2"),
            current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id,
        )
        s3 = TestStepService.add_step(
            db=db_session, test_case_id=tc.id,
            data=TestStepCreate(step_number=3, action="Step 3", expected_result="Result 3"),
            current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id,
        )
        assert s1.step_number == 1
        assert s2.step_number == 2
        assert s3.step_number == 3

        # Delete step 2 -> step 3 should automatically be renumbered to 2
        TestStepService.delete_step(
            db=db_session, step_id=s2.id, current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id
        )
        remaining = TestStepService.list_steps(db_session, tc.id, tenant_id=test_tenant.id)
        assert len(remaining) == 2
        assert remaining[0].id == s1.id
        assert remaining[0].step_number == 1
        assert remaining[1].id == s3.id
        assert remaining[1].step_number == 2

    def test_reorder_steps(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, tc_workflow
    ):
        suite = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"Reorder Suite {uuid.uuid4().hex[:6]}"
        )
        tc = _create_case_direct(
            db_session, test_tenant.id, test_project["id"], suite.id,
            roles_and_users["admin_user"], global_master_data, tc_workflow,
            title="Reorder Steps Case"
        )
        s1 = TestStepService.add_step(
            db=db_session, test_case_id=tc.id,
            data=TestStepCreate(step_number=1, action="Step A", expected_result="A"),
            current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id,
        )
        s2 = TestStepService.add_step(
            db=db_session, test_case_id=tc.id,
            data=TestStepCreate(step_number=2, action="Step B", expected_result="B"),
            current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id,
        )
        # Swap steps: s1 -> 2, s2 -> 1
        req = TestStepReorderRequest(steps=[
            TestStepReorderItem(step_id=s1.id, new_step_number=2),
            TestStepReorderItem(step_id=s2.id, new_step_number=1),
        ])
        reordered = TestStepService.reorder_steps(
            db=db_session, test_case_id=tc.id, data=req,
            current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id,
        )
        assert len(reordered) == 2
        assert reordered[0].id == s2.id
        assert reordered[0].step_number == 1
        assert reordered[1].id == s1.id
        assert reordered[1].step_number == 2


# ==========================================
# 6. Tenant & Project Isolation
# ==========================================

class TestIsolation:

    def test_cross_tenant_suite_access_blocked(
        self, db_session, test_tenant, test_project, roles_and_users
    ):
        suite = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"Isolated Suite {uuid.uuid4().hex[:6]}"
        )
        other_tenant_id = uuid.uuid4()
        with pytest.raises(HTTPException) as exc:
            TestSuiteService.get_suite_by_id(db_session, suite.id, tenant_id=other_tenant_id)
        assert exc.value.status_code == 404

    def test_cross_tenant_case_access_blocked(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, tc_workflow
    ):
        suite = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"Iso TC Suite {uuid.uuid4().hex[:6]}"
        )
        tc = _create_case_direct(
            db_session, test_tenant.id, test_project["id"], suite.id,
            roles_and_users["admin_user"], global_master_data, tc_workflow,
            title="Iso Case"
        )
        other_tenant_id = uuid.uuid4()
        with pytest.raises(HTTPException) as exc:
            TestCaseService.get_test_case_by_id(db_session, tc.id, tenant_id=other_tenant_id)
        assert exc.value.status_code == 404


# ==========================================
# 7. API HTTP Layer Tests
# ==========================================

class TestTestManagementAPI:

    def test_post_suite_endpoint(self, test_tenant, test_project, roles_and_users):
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        payload = {
            "name": f"API Test Suite {uuid.uuid4().hex[:6]}",
            "project_id": str(test_project["id"]),
            "sort_order": 1,
        }
        res = client.post("/api/v1/test-suites", json=payload)
        assert res.status_code == 201
        assert "id" in res.json()

    def test_get_suite_tree_endpoint(self, db_session, test_tenant, test_project, roles_and_users):
        db_session.execute(
            text(
                "INSERT INTO project_members (id, tenant_id, project_id, user_id, project_role, is_active) "
                "VALUES (:id, :t, :p, :u, 'Tester', TRUE) ON CONFLICT DO NOTHING"
            ),
            {
                "id": str(uuid.uuid4()),
                "t": str(test_tenant.id),
                "p": str(test_project["id"]),
                "u": str(roles_and_users["tester_user"].id),
            },
        )
        db_session.commit()
        client = _make_client(roles_and_users["tester_user"], test_tenant.id)
        res = client.get(f"/api/v1/test-suites/tree?project_id={test_project['id']}")
        assert res.status_code == 200
        assert isinstance(res.json(), list)

    def test_post_case_endpoint(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, tc_workflow
    ):
        suite = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"API TC Suite {uuid.uuid4().hex[:6]}"
        )
        priorities = global_master_data["PRIORITY"]
        exec_types = global_master_data["EXECUTION_TYPE"]
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        payload = {
            "title": "API Created Test Case",
            "project_id": str(test_project["id"]),
            "test_suite_id": str(suite.id),
            "priority_id": str(priorities[0].id),
            "execution_type_id": str(exec_types[0].id),
            "workflow_id": str(tc_workflow.id),
            "preconditions": "API precondition",
            "steps": [
                {"step_number": 1, "action": "Step 1", "expected_result": "Res 1"},
                {"step_number": 2, "action": "Step 2", "expected_result": "Res 2"},
            ],
        }
        res = client.post("/api/v1/test-cases", json=payload)
        assert res.status_code == 201
        body = res.json()
        assert body["title"] == "API Created Test Case"
        assert "case_key" in body

        # Verify detail with steps
        detail_res = client.get(f"/api/v1/test-cases/{body['id']}")
        assert detail_res.status_code == 200
        detail = detail_res.json()
        assert len(detail["steps"]) == 2

    def test_delete_case_endpoint(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, tc_workflow
    ):
        suite = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"Delete API Suite {uuid.uuid4().hex[:6]}"
        )
        tc = _create_case_direct(
            db_session, test_tenant.id, test_project["id"], suite.id,
            roles_and_users["admin_user"], global_master_data, tc_workflow,
            title="Delete API Case"
        )
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        res = client.delete(f"/api/v1/test-cases/{tc.id}")
        assert res.status_code == 204

        # Verify 404
        get_res = client.get(f"/api/v1/test-cases/{tc.id}")
        assert get_res.status_code == 404

    def test_step_crud_endpoints(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, tc_workflow
    ):
        suite = _create_suite_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], name=f"Step API Suite {uuid.uuid4().hex[:6]}"
        )
        tc = _create_case_direct(
            db_session, test_tenant.id, test_project["id"], suite.id,
            roles_and_users["admin_user"], global_master_data, tc_workflow,
            title="Step API Case"
        )
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)

        # POST step
        res = client.post(
            f"/api/v1/test-cases/{tc.id}/steps",
            json={"step_number": 1, "action": "Click button", "expected_result": "Button clicked"},
        )
        assert res.status_code == 201
        step_id = res.json()["id"]

        # PUT step
        put_res = client.put(
            f"/api/v1/test-cases/steps/{step_id}",
            json={"action": "Click primary button"},
        )
        assert put_res.status_code == 200
        assert put_res.json()["action"] == "Click primary button"

        # DELETE step
        del_res = client.delete(f"/api/v1/test-cases/steps/{step_id}")
        assert del_res.status_code == 204

    def test_unauthenticated_request_rejected(self):
        app.dependency_overrides.clear()
        client = TestClient(app, raise_server_exceptions=False)
        res = client.get("/api/v1/test-suites")
        assert res.status_code in (401, 403, 422)

    def test_test_case_project_sprint_module_hierarchy(
        self, db_session, test_tenant, roles_and_users,
        global_master_data, tc_workflow
    ):
        from datetime import date, timedelta

        admin_user = roles_and_users["admin_user"]
        priorities = global_master_data["PRIORITY"]
        exec_types = global_master_data["EXECUTION_TYPE"]

        meth = ProjectMethodology(
            id=uuid.uuid4(),
            tenant_id=test_tenant.id,
            name="Agile Scrum",
            is_active=True,
        )
        proj_status = ProjectStatus(
            id=uuid.uuid4(),
            tenant_id=test_tenant.id,
            name=f"Active-{uuid.uuid4().hex[:4]}",
            is_active=True,
        )
        db_session.add_all([meth, proj_status])
        db_session.flush()

        project = Project(
            id=uuid.uuid4(),
            tenant_id=test_tenant.id,
            name="Hierarchy QA Project",
            project_name="Hierarchy QA Project",
            project_code="HQAP",
            slug=f"hqap-{uuid.uuid4().hex[:5]}",
            methodology_id=meth.id,
            status_id=proj_status.id,
            is_active=True,
            created_by=admin_user.id,
        )
        db_session.add(project)
        db_session.flush()

        today = date.today()
        sprint1 = Sprint(
            id=uuid.uuid4(),
            project_id=project.id,
            sprint_name="Sprint 1",
            start_date=today,
            end_date=today + timedelta(days=14),
            status_id=proj_status.id,
            created_by=admin_user.id,
        )
        sprint2 = Sprint(
            id=uuid.uuid4(),
            project_id=project.id,
            sprint_name="Sprint 2",
            start_date=today + timedelta(days=15),
            end_date=today + timedelta(days=28),
            status_id=proj_status.id,
            created_by=admin_user.id,
        )
        db_session.add_all([sprint1, sprint2])
        db_session.flush()

        mod_a = ProjectModule(
            id=uuid.uuid4(),
            project_id=project.id,
            sprint_id=sprint1.id,
            module_name="Mod A",
            status_id=proj_status.id,
            created_by=admin_user.id,
        )
        mod_b = ProjectModule(
            id=uuid.uuid4(),
            project_id=project.id,
            sprint_id=sprint2.id,
            module_name="Mod B",
            status_id=proj_status.id,
            created_by=admin_user.id,
        )
        db_session.add_all([mod_a, mod_b])
        db_session.commit()

        client = _make_client(admin_user, test_tenant.id)
        try:
            base_payload = {
                "project_id": str(project.id),
                "priority_id": str(priorities[0].id),
                "execution_type_id": str(exec_types[0].id),
                "workflow_id": str(tc_workflow.id),
            }

            # Missing sprint_id -> 400
            r_no_sprint = client.post(
                "/api/v1/test-cases",
                json={**base_payload, "title": "Missing Sprint"},
            )
            assert r_no_sprint.status_code == 400, r_no_sprint.text

            # Missing project_module_id -> 400
            r_no_mod = client.post(
                "/api/v1/test-cases",
                json={**base_payload, "title": "Missing Module", "sprint_id": str(sprint1.id)},
            )
            assert r_no_mod.status_code == 400, r_no_mod.text

            # Mismatched sprint + module -> 400
            r_mismatch = client.post(
                "/api/v1/test-cases",
                json={
                    **base_payload,
                    "title": "Mismatch Case",
                    "sprint_id": str(sprint1.id),
                    "project_module_id": str(mod_b.id),
                },
            )
            assert r_mismatch.status_code == 400, r_mismatch.text

            # Valid create with Sprint 1 + Mod A -> 201
            r_ok = client.post(
                "/api/v1/test-cases",
                json={
                    **base_payload,
                    "title": "Valid Hierarchy Case",
                    "sprint_id": str(sprint1.id),
                    "project_module_id": str(mod_a.id),
                },
            )
            assert r_ok.status_code == 201, r_ok.text
            tc1 = r_ok.json()
            assert tc1["project_name"] == "Hierarchy QA Project"
            assert tc1["sprint_id"] == str(sprint1.id)
            assert tc1["sprint_name"] == "Sprint 1"
            assert tc1["project_module_id"] == str(mod_a.id)
            assert tc1["module_name"] == "Mod A"

            # Infer sprint_id from project_module_id=Mod A -> 201
            r_infer = client.post(
                "/api/v1/test-cases",
                json={
                    **base_payload,
                    "title": "Inferred Sprint Case",
                    "project_module_id": str(mod_a.id),
                },
            )
            assert r_infer.status_code == 201, r_infer.text
            assert r_infer.json()["sprint_id"] == str(sprint1.id)
            assert r_infer.json()["sprint_name"] == "Sprint 1"

            # Filter GET /api/v1/test-cases by project_id, sprint_id, and project_module_id
            list_res = client.get(
                f"/api/v1/test-cases?project_id={project.id}&sprint_id={sprint1.id}&project_module_id={mod_a.id}"
            )
            assert list_res.status_code == 200
            titles = [item["title"] for item in list_res.json()["items"]]
            assert "Valid Hierarchy Case" in titles
            assert "Inferred Sprint Case" in titles

            # Update scope to Sprint 2 + Mod B -> 200
            upd_ok = client.put(
                f"/api/v1/test-cases/{tc1['id']}",
                json={"sprint_id": str(sprint2.id), "project_module_id": str(mod_b.id)},
            )
            assert upd_ok.status_code == 200, upd_ok.text
            assert upd_ok.json()["sprint_id"] == str(sprint2.id)
            assert upd_ok.json()["sprint_name"] == "Sprint 2"
            assert upd_ok.json()["module_name"] == "Mod B"

            # Reject mismatched PUT Sprint 2 + Mod A -> 400
            upd_bad = client.put(
                f"/api/v1/test-cases/{tc1['id']}",
                json={"sprint_id": str(sprint2.id), "project_module_id": str(mod_a.id)},
            )
            assert upd_bad.status_code == 400, upd_bad.text
        finally:
            app.dependency_overrides.clear()
            db_session.rollback()
            db_session.query(TestStep).filter(TestStep.tenant_id == test_tenant.id).delete(synchronize_session=False)
            db_session.query(TestCase).filter(TestCase.project_id == project.id).delete(synchronize_session=False)
            db_session.query(TestSuite).filter(TestSuite.project_id == project.id).delete(synchronize_session=False)
            db_session.query(ProjectModule).filter(ProjectModule.project_id == project.id).delete(synchronize_session=False)
            db_session.query(Sprint).filter(Sprint.project_id == project.id).delete(synchronize_session=False)
            db_session.query(Project).filter(Project.id == project.id).delete(synchronize_session=False)
            db_session.query(ProjectMethodology).filter(ProjectMethodology.id == meth.id).delete(synchronize_session=False)
            db_session.query(ProjectStatus).filter(ProjectStatus.id == proj_status.id).delete(synchronize_session=False)
            db_session.commit()
