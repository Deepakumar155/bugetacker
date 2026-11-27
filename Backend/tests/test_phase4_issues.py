"""
Phase 4: Issue & Bug Management — Comprehensive Tests
Covers: CRUD, key generation, category enforcement, master data scope,
        workflow integration, transitions, comments, history, RBAC, pagination,
        parent issues, soft delete, tenant isolation.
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
from models.issue import Issue, IssueComment, IssueHistory
from models.approval_config import ApprovalConfig
from models.workflow import Workflow, WorkflowState, WorkflowTransition, WorkflowApproval
from models.master_data import MasterDataOption
from schemas.issue import (
    IssueCreate,
    IssueUpdate,
    IssueTransitionRequest,
    IssueCommentCreate,
    IssueCommentUpdate,
    IssueCategory,
)
from services.issue_service import IssueService, IssueCommentService, IssueHistoryService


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
        tenant_name="Phase 4 Issues Tenant",
        slug=f"p4-iss-{uuid.uuid4().hex[:8]}",
        is_active=True,
    )
    db_session.add(tenant)
    db_session.commit()
    db_session.refresh(tenant)
    yield tenant

    # Cleanup in FK-safe order
    db_session.rollback()
    db_session.query(IssueHistory).filter(IssueHistory.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.query(IssueComment).filter(IssueComment.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.query(Issue).filter(Issue.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.execute(
        text("DELETE FROM project_members WHERE tenant_id = :t"),
        {"t": str(tenant.id)},
    )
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
    slug = f"P4-{uuid.uuid4().hex[:6].upper()}"
    db_session.execute(
        text(
            "INSERT INTO projects (id, tenant_id, name, slug, description, settings, is_active, created_at, updated_at) "
            "VALUES (:id, :tenant_id, :name, :slug, NULL, '{}', TRUE, NOW(), NOW())"
        ),
        {
            "id": str(uuid.uuid4()),
            "tenant_id": str(test_tenant.id),
            "name": "Phase 4 Test Project",
            "slug": slug,
        },
    )
    db_session.commit()
    row = db_session.execute(
        text("SELECT id, slug FROM projects WHERE tenant_id = :t AND slug = :s"),
        {"t": str(test_tenant.id), "s": slug},
    ).fetchone()
    yield {"id": uuid.UUID(str(row[0])), "slug": row[1]}


@pytest.fixture(scope="module")
def roles_and_users(db_session: Session, test_tenant: Tenant, test_project: dict):
    admin_role = Role(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        role_name="Admin",
        description="Tenant Admin",
        permissions={"admin": True, "issue:create": True, "issue:read": True,
                     "issue:update": True, "issue:delete": True, "comment:create": True},
        is_active=True,
    )
    dev_role = Role(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        role_name="Developer",
        description="Dev",
        permissions={"issue:read": True, "issue:create": True, "comment:create": True},
        is_active=True,
    )
    other_role = Role(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        role_name="Guest",
        description="Read-only guest",
        permissions={"issue:read": True},
        is_active=True,
    )
    db_session.add_all([admin_role, dev_role, other_role])
    db_session.commit()

    admin_user = User(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        email=f"admin-p4-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy_hash",
        first_name="Admin",
        last_name="User",
        role_id=admin_role.id,
        is_active=True,
        is_platform_admin=False,
    )
    dev_user = User(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        email=f"dev-p4-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy_hash",
        first_name="Dev",
        last_name="User",
        role_id=dev_role.id,
        is_active=True,
        is_platform_admin=False,
    )
    other_user = User(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        email=f"guest-p4-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy_hash",
        first_name="Guest",
        last_name="User",
        role_id=other_role.id,
        is_active=True,
        is_platform_admin=False,
    )
    db_session.add_all([admin_user, dev_user, other_user])
    db_session.commit()

    for member in (admin_user, dev_user, other_user):
        db_session.execute(
            text(
                "INSERT INTO project_members (id, tenant_id, project_id, user_id, project_role, is_active) "
                "VALUES (:id, :tenant_id, :project_id, :user_id, 'Developer', true)"
            ),
            {
                "id": str(uuid.uuid4()),
                "tenant_id": str(test_tenant.id),
                "project_id": str(test_project["id"]),
                "user_id": str(member.id),
            },
        )
    db_session.commit()

    yield {
        "admin_role": admin_role,
        "dev_role": dev_role,
        "other_role": other_role,
        "admin_user": admin_user,
        "dev_user": dev_user,
        "other_user": other_user,
    }

    db_session.rollback()
    db_session.query(IssueHistory).filter(IssueHistory.tenant_id == test_tenant.id).delete(synchronize_session=False)
    db_session.query(IssueComment).filter(IssueComment.tenant_id == test_tenant.id).delete(synchronize_session=False)
    db_session.query(Issue).filter(Issue.tenant_id == test_tenant.id).delete(synchronize_session=False)
    db_session.query(User).filter(User.id.in_([admin_user.id, dev_user.id, other_user.id])).delete(synchronize_session=False)
    db_session.query(Role).filter(Role.id.in_([admin_role.id, dev_role.id, other_role.id])).delete(synchronize_session=False)
    db_session.commit()


@pytest.fixture(scope="module")
def global_master_data(db_session: Session):
    """Fetch global (tenant_id IS NULL) master data seeded in Phase 2."""
    mdos = db_session.query(MasterDataOption).filter(
        MasterDataOption.tenant_id.is_(None)
    ).all()
    result = {}
    for m in mdos:
        result.setdefault(m.category, []).append(m)
    return result


@pytest.fixture(scope="module")
def issue_workflow(db_session: Session):
    """Fetch the global Standard Issue Workflow."""
    wf = db_session.query(Workflow).filter(
        Workflow.tenant_id.is_(None),
        Workflow.entity_type == "ISSUE",
        Workflow.is_active.is_(True),
    ).first()
    assert wf is not None, "Global Issue workflow must exist"
    return wf


@pytest.fixture(scope="module")
def bug_workflow(db_session: Session):
    """Fetch the global Standard Bug Workflow."""
    wf = db_session.query(Workflow).filter(
        Workflow.tenant_id.is_(None),
        Workflow.entity_type == "BUG",
        Workflow.is_active.is_(True),
    ).first()
    assert wf is not None, "Global Bug workflow must exist"
    return wf


# ==========================================
# Helper
# ==========================================

def _make_client(user: User, tenant_id: uuid.UUID) -> TestClient:
    """Build a TestClient with the given user/tenant injected."""
    client = TestClient(app, raise_server_exceptions=True)
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[get_current_tenant_id] = lambda: tenant_id
    return client


def _create_issue_direct(
    db: Session,
    tenant_id: uuid.UUID,
    project_id: uuid.UUID,
    reporter: User,
    global_master_data: dict,
    issue_workflow: Workflow,
    **overrides,
) -> Issue:
    """Create a minimal ISSUE via IssueService."""
    mdo = {cat: options[0] for cat, options in global_master_data.items()}
    data = IssueCreate(
        title=overrides.get("title", "Test Issue"),
        issue_category=overrides.get("issue_category", IssueCategory.ISSUE),
        issue_type_id=overrides.get("issue_type_id", mdo["ISSUE_TYPE"].id),
        priority_id=overrides.get("priority_id", mdo["PRIORITY"].id),
        project_id=project_id,
        workflow_id=overrides.get("workflow_id", issue_workflow.id),
        description=overrides.get("description", None),
        severity_id=overrides.get("severity_id", None),
        steps_to_reproduce=overrides.get("steps_to_reproduce", None),
        parent_issue_id=overrides.get("parent_issue_id", None),
        assignee_id=overrides.get("assignee_id", None),
    )
    return IssueService.create_issue(
        db=db,
        data=data,
        current_user=reporter,
        tenant_id=tenant_id,
    )


# ==========================================
# 1. Issue CRUD
# ==========================================

class TestIssueCRUD:

    def test_create_issue_type_success(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        """Create a minimal ISSUE-category issue."""
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="First Issue",
        )
        assert issue.id is not None
        assert issue.issue_category == "ISSUE"
        assert issue.tenant_id == test_tenant.id
        assert issue.project_id == test_project["id"]
        assert not issue.is_deleted

    def test_create_bug_category_success(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, bug_workflow
    ):
        """Create a BUG with all mandatory BUG fields."""
        mdo = {cat: opts[0] for cat, opts in global_master_data.items()}
        data = IssueCreate(
            title="A Real Bug",
            issue_category=IssueCategory.BUG,
            issue_type_id=mdo["ISSUE_TYPE"].id,
            priority_id=mdo["PRIORITY"].id,
            severity_id=mdo["SEVERITY"].id,
            steps_to_reproduce="Step 1: reproduce it",
            project_id=test_project["id"],
            workflow_id=bug_workflow.id,
        )
        bug = IssueService.create_issue(
            db=db_session, data=data,
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        assert bug.issue_category == "BUG"
        assert bug.severity_id is not None
        assert bug.steps_to_reproduce == "Step 1: reproduce it"

    def test_get_issue_by_id(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="Fetch By ID",
        )
        fetched = IssueService.get_issue_by_id(
            db_session, issue.id, tenant_id=test_tenant.id
        )
        assert fetched.id == issue.id
        assert fetched.title == "Fetch By ID"

    def test_list_issues_returns_tenant_issues(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        for i in range(3):
            _create_issue_direct(
                db_session, test_tenant.id, test_project["id"],
                roles_and_users["admin_user"], global_master_data, issue_workflow,
                title=f"List Issue {i}",
            )
        items, total = IssueService.list_issues(
            db_session, tenant_id=test_tenant.id, limit=50
        )
        assert total >= 3

    def test_update_issue_title(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="Before Update",
        )
        updated = IssueService.update_issue(
            db=db_session,
            issue_id=issue.id,
            data=IssueUpdate(title="After Update"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        assert updated.title == "After Update"

    def test_soft_delete_issue(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="To Be Deleted",
        )
        IssueService.soft_delete_issue(
            db=db_session,
            issue_id=issue.id,
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        with pytest.raises(HTTPException) as exc_info:
            IssueService.get_issue_by_id(db_session, issue.id, tenant_id=test_tenant.id)
        assert exc_info.value.status_code == 404


# ==========================================
# 2. Issue Key Generation
# ==========================================

class TestIssueKeyGeneration:

    def test_key_format_matches_slug(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        """Issue key must be {PROJECT_SLUG}-{N}."""
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="Key Format Test",
        )
        slug = test_project["slug"]
        assert issue.issue_key.startswith(slug + "-")
        num_part = issue.issue_key.split("-")[-1]
        assert num_part.isdigit()

    def test_sequential_numbers(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        """Consecutive issues get consecutive numbers."""
        i1 = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="Seq Issue A",
        )
        i2 = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="Seq Issue B",
        )
        assert i2.issue_number == i1.issue_number + 1


# ==========================================
# 3. Category Enforcement
# ==========================================

class TestCategoryEnforcement:

    def test_bug_without_severity_raises_validation_error(
        self, global_master_data
    ):
        mdo = {cat: opts[0] for cat, opts in global_master_data.items()}
        with pytest.raises(Exception):  # pydantic ValueError / ValidationError
            IssueCreate(
                title="Bug Missing Severity",
                issue_category=IssueCategory.BUG,
                issue_type_id=mdo["ISSUE_TYPE"].id,
                priority_id=mdo["PRIORITY"].id,
                project_id=uuid.uuid4(),
                steps_to_reproduce="Some steps",
                # severity_id omitted → validation error
            )

    def test_bug_without_steps_raises_validation_error(
        self, global_master_data
    ):
        mdo = {cat: opts[0] for cat, opts in global_master_data.items()}
        with pytest.raises(Exception):
            IssueCreate(
                title="Bug Missing Steps",
                issue_category=IssueCategory.BUG,
                issue_type_id=mdo["ISSUE_TYPE"].id,
                priority_id=mdo["PRIORITY"].id,
                severity_id=mdo["SEVERITY"].id,
                project_id=uuid.uuid4(),
                # steps_to_reproduce omitted
            )

    def test_issue_without_severity_ok(self, global_master_data, issue_workflow):
        """ISSUE category does not require severity_id."""
        mdo = {cat: opts[0] for cat, opts in global_master_data.items()}
        schema = IssueCreate(
            title="Normal Issue",
            issue_category=IssueCategory.ISSUE,
            issue_type_id=mdo["ISSUE_TYPE"].id,
            priority_id=mdo["PRIORITY"].id,
            project_id=uuid.uuid4(),
        )
        assert schema.severity_id is None


# ==========================================
# 4. Master Data Scope Validation
# ==========================================

class TestMasterDataScopeValidation:

    def test_wrong_category_mdo_as_issue_type_raises_error(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        """Using a PRIORITY option as issue_type_id must fail."""
        mdo = {cat: opts[0] for cat, opts in global_master_data.items()}
        data = IssueCreate(
            title="Bad Master Data",
            issue_category=IssueCategory.ISSUE,
            issue_type_id=mdo["PRIORITY"].id,   # Wrong category
            priority_id=mdo["PRIORITY"].id,
            project_id=test_project["id"],
        )
        with pytest.raises(HTTPException) as exc:
            IssueService.create_issue(
                db=db_session, data=data,
                current_user=roles_and_users["admin_user"],
                tenant_id=test_tenant.id,
            )
        assert exc.value.status_code == 400

    def test_cross_tenant_master_data_raises_error(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        """A MasterDataOption belonging to another tenant must be rejected."""
        # Create a separate tenant and its own master data option
        other_tenant = Tenant(
            id=uuid.uuid4(),
            tenant_name="Other Tenant MDO",
            slug=f"oth-{uuid.uuid4().hex[:6]}",
            is_active=True,
        )
        db_session.add(other_tenant)
        db_session.commit()
        other_mdo = MasterDataOption(
            id=uuid.uuid4(),
            tenant_id=other_tenant.id,
            category="ISSUE_TYPE",
            code="CUSTOM",
            display_name="Custom",
            is_active=True,
            is_system=False,
            sort_order=99,
        )
        db_session.add(other_mdo)
        db_session.commit()

        mdo = {cat: opts[0] for cat, opts in global_master_data.items()}
        data = IssueCreate(
            title="Cross Tenant MDO Test",
            issue_category=IssueCategory.ISSUE,
            issue_type_id=other_mdo.id,   # Belongs to other_tenant
            priority_id=mdo["PRIORITY"].id,
            project_id=test_project["id"],
            workflow_id=issue_workflow.id,
        )
        try:
            with pytest.raises(HTTPException) as exc:
                IssueService.create_issue(
                    db=db_session, data=data,
                    current_user=roles_and_users["admin_user"],
                    tenant_id=test_tenant.id,
                )
            assert exc.value.status_code == 400
        finally:
            db_session.rollback()
            db_session.query(MasterDataOption).filter(MasterDataOption.id == other_mdo.id).delete()
            db_session.query(Tenant).filter(Tenant.id == other_tenant.id).delete()
            db_session.commit()


# ==========================================
# 5. Workflow Integration
# ==========================================

class TestWorkflowIntegration:

    def test_issue_starts_at_initial_state(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="Starts At Initial",
        )
        initial_state = db_session.query(WorkflowState).filter(
            WorkflowState.workflow_id == issue_workflow.id,
            WorkflowState.is_initial.is_(True),
        ).first()
        assert issue.current_state_id == initial_state.id

    def test_wrong_entity_type_workflow_rejected(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, bug_workflow
    ):
        """Bug workflow cannot be assigned to an ISSUE-category issue."""
        mdo = {cat: opts[0] for cat, opts in global_master_data.items()}
        data = IssueCreate(
            title="Wrong Workflow",
            issue_category=IssueCategory.ISSUE,
            issue_type_id=mdo["ISSUE_TYPE"].id,
            priority_id=mdo["PRIORITY"].id,
            project_id=test_project["id"],
            workflow_id=bug_workflow.id,   # bug workflow for ISSUE category
        )
        with pytest.raises(HTTPException) as exc:
            IssueService.create_issue(
                db=db_session, data=data,
                current_user=roles_and_users["admin_user"],
                tenant_id=test_tenant.id,
            )
        assert exc.value.status_code == 400


# ==========================================
# 6. Workflow Transitions
# ==========================================

class TestWorkflowTransitions:

    def test_valid_transition_changes_state(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="Transition Test",
        )
        # Find transition from initial state
        trans = db_session.query(WorkflowTransition).filter(
            WorkflowTransition.workflow_id == issue_workflow.id,
            WorkflowTransition.from_state_id == issue.current_state_id,
        ).first()
        assert trans is not None, "Must have transition from initial state"

        req = IssueTransitionRequest(transition_id=trans.id)
        updated = IssueService.transition_issue(
            db=db_session,
            issue_id=issue.id,
            data=req,
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        assert updated.current_state_id == trans.to_state_id

    def test_transition_from_wrong_state_rejected(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="Wrong State Transition",
        )
        initial_state = db_session.query(WorkflowState).filter(
            WorkflowState.workflow_id == issue_workflow.id,
            WorkflowState.is_initial.is_(True),
        ).first()
        # Find a transition NOT from the initial state
        wrong_trans = db_session.query(WorkflowTransition).filter(
            WorkflowTransition.workflow_id == issue_workflow.id,
            WorkflowTransition.from_state_id != initial_state.id,
        ).first()
        if wrong_trans is None:
            pytest.skip("No suitable non-initial transition found in workflow")

        req = IssueTransitionRequest(transition_id=wrong_trans.id)
        with pytest.raises(HTTPException) as exc:
            IssueService.transition_issue(
                db=db_session,
                issue_id=issue.id,
                data=req,
                current_user=roles_and_users["admin_user"],
                tenant_id=test_tenant.id,
            )
        assert exc.value.status_code == 400

    def test_transition_cross_workflow_rejected(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow, bug_workflow
    ):
        """A transition from the bug workflow cannot be applied to an ISSUE issue."""
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="Cross Workflow Transition",
        )
        bug_trans = db_session.query(WorkflowTransition).filter(
            WorkflowTransition.workflow_id == bug_workflow.id,
        ).first()
        assert bug_trans is not None

        req = IssueTransitionRequest(transition_id=bug_trans.id)
        with pytest.raises(HTTPException) as exc:
            IssueService.transition_issue(
                db=db_session,
                issue_id=issue.id,
                data=req,
                current_user=roles_and_users["admin_user"],
                tenant_id=test_tenant.id,
            )
        assert exc.value.status_code == 400


# ==========================================
# 7. Issue History
# ==========================================

class TestIssueHistory:

    def test_history_created_on_create(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="History On Create",
        )
        history = IssueHistoryService.list_history(
            db=db_session, issue_id=issue.id, tenant_id=test_tenant.id
        )
        # At minimum the status (initial state) history should be recorded
        assert len(history) >= 1

    def test_history_created_on_update(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="History Before Update",
        )
        mdo = {cat: opts[0] for cat, opts in global_master_data.items()}
        priorities = global_master_data.get("PRIORITY", [])
        new_priority = priorities[1] if len(priorities) > 1 else priorities[0]
        IssueService.update_issue(
            db=db_session,
            issue_id=issue.id,
            data=IssueUpdate(priority_id=new_priority.id),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        history = IssueHistoryService.list_history(
            db=db_session, issue_id=issue.id, tenant_id=test_tenant.id
        )
        field_names = [h.field_name for h in history]
        assert "priority_id" in field_names

    def test_history_created_on_transition(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="History On Transition",
        )
        trans = db_session.query(WorkflowTransition).filter(
            WorkflowTransition.workflow_id == issue_workflow.id,
            WorkflowTransition.from_state_id == issue.current_state_id,
        ).first()
        req = IssueTransitionRequest(transition_id=trans.id)
        IssueService.transition_issue(
            db=db_session,
            issue_id=issue.id,
            data=req,
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        history = IssueHistoryService.list_history(
            db=db_session, issue_id=issue.id, tenant_id=test_tenant.id
        )
        field_names = [h.field_name for h in history]
        assert "current_state_id" in field_names


# ==========================================
# 8. Issue Comments
# ==========================================

class TestIssueComments:

    def test_create_and_list_comments(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="Commented Issue",
        )
        IssueCommentService.create_comment(
            db=db_session,
            issue_id=issue.id,
            data=IssueCommentCreate(comment_body="First comment"),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        IssueCommentService.create_comment(
            db=db_session,
            issue_id=issue.id,
            data=IssueCommentCreate(comment_body="Internal note", is_internal=True),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        public_comments = IssueCommentService.list_comments(
            db=db_session, issue_id=issue.id, tenant_id=test_tenant.id,
            include_internal=False,
        )
        all_comments = IssueCommentService.list_comments(
            db=db_session, issue_id=issue.id, tenant_id=test_tenant.id,
            include_internal=True,
        )
        assert len(public_comments) == 1
        assert len(all_comments) == 2

    def test_update_comment_by_author_ok(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="Comment Author Update",
            assignee_id=roles_and_users["dev_user"].id,
        )
        comment = IssueCommentService.create_comment(
            db=db_session,
            issue_id=issue.id,
            data=IssueCommentCreate(comment_body="Original"),
            current_user=roles_and_users["dev_user"],
            tenant_id=test_tenant.id,
        )
        updated = IssueCommentService.update_comment(
            db=db_session,
            comment_id=comment.id,
            data=IssueCommentUpdate(comment_body="Edited"),
            current_user=roles_and_users["dev_user"],
            tenant_id=test_tenant.id,
        )
        assert updated.comment_body == "Edited"
        assert updated.is_edited is True

    def test_update_comment_by_non_author_rejected(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="Comment Non-Author Rejected",
            assignee_id=roles_and_users["dev_user"].id,
        )
        comment = IssueCommentService.create_comment(
            db=db_session,
            issue_id=issue.id,
            data=IssueCommentCreate(comment_body="Dev's comment"),
            current_user=roles_and_users["dev_user"],
            tenant_id=test_tenant.id,
        )
        with pytest.raises(HTTPException) as exc:
            IssueCommentService.update_comment(
                db=db_session,
                comment_id=comment.id,
                data=IssueCommentUpdate(comment_body="Hacked"),
                current_user=roles_and_users["other_user"],  # Different user
                tenant_id=test_tenant.id,
            )
        assert exc.value.status_code in (403, 404)

    def test_soft_delete_comment(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="Comment Delete Test",
            assignee_id=roles_and_users["dev_user"].id,
        )
        comment = IssueCommentService.create_comment(
            db=db_session,
            issue_id=issue.id,
            data=IssueCommentCreate(comment_body="To be deleted"),
            current_user=roles_and_users["dev_user"],
            tenant_id=test_tenant.id,
        )
        IssueCommentService.delete_comment(
            db=db_session,
            comment_id=comment.id,
            current_user=roles_and_users["dev_user"],
            tenant_id=test_tenant.id,
        )
        comments = IssueCommentService.list_comments(
            db=db_session, issue_id=issue.id, tenant_id=test_tenant.id,
            include_internal=True,
        )
        active = [c for c in comments if not c.is_deleted]
        assert all(c.id != comment.id for c in active)


# ==========================================
# 9. Pagination & Search
# ==========================================

class TestPaginationAndSearch:

    def test_pagination_offset_limit(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        for i in range(5):
            _create_issue_direct(
                db_session, test_tenant.id, test_project["id"],
                roles_and_users["admin_user"], global_master_data, issue_workflow,
                title=f"Paginated Issue {i}",
            )
        page1_items, page1_total = IssueService.list_issues(db_session, tenant_id=test_tenant.id, limit=3, offset=0)
        page2_items, _total = IssueService.list_issues(db_session, tenant_id=test_tenant.id, limit=3, offset=3)
        assert len(page1_items) <= 3
        # Different pages must not overlap (by id)
        ids1 = {i.id for i in page1_items}
        ids2 = {i.id for i in page2_items}
        assert ids1.isdisjoint(ids2)

    def test_search_by_title(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        unique = uuid.uuid4().hex[:8]
        _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title=f"SearchableTitle-{unique}",
        )
        items, total = IssueService.list_issues(
            db_session, tenant_id=test_tenant.id, search=unique
        )
        assert total >= 1
        assert any(unique in i.title for i in items)


# ==========================================
# 10. Parent Issue
# ==========================================

class TestParentIssue:

    def test_valid_parent_in_same_project(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        parent = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="Parent Issue",
        )
        child = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="Child Issue",
            parent_issue_id=parent.id,
        )
        assert child.parent_issue_id == parent.id

    def test_self_referential_parent_rejected(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="Self-ref Parent",
        )
        with pytest.raises(HTTPException) as exc:
            IssueService.update_issue(
                db=db_session,
                issue_id=issue.id,
                data=IssueUpdate(parent_issue_id=issue.id),
                current_user=roles_and_users["admin_user"],
                tenant_id=test_tenant.id,
            )
        assert exc.value.status_code == 400


# ==========================================
# 11. Tenant Isolation
# ==========================================

class TestTenantIsolation:

    def test_cross_tenant_issue_access_blocked(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="Isolated Issue",
        )
        # Try to access from a different tenant
        other_tenant_id = uuid.uuid4()
        with pytest.raises(HTTPException) as exc:
            IssueService.get_issue_by_id(
                db_session, issue.id, tenant_id=other_tenant_id
            )
        assert exc.value.status_code == 404


# ==========================================
# 12. API Endpoint Tests (HTTP layer)
# ==========================================

class TestIssueAPI:

    def test_post_issue_endpoint(
        self, test_tenant, test_project, roles_and_users, global_master_data, issue_workflow
    ):
        mdo = {cat: opts[0] for cat, opts in global_master_data.items()}
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        payload = {
            "title": "API Created Issue",
            "issue_category": "ISSUE",
            "issue_type_id": str(mdo["ISSUE_TYPE"].id),
            "priority_id": str(mdo["PRIORITY"].id),
            "project_id": str(test_project["id"]),
            "workflow_id": str(issue_workflow.id),
        }
        response = client.post("/api/v1/issues", json=payload)
        assert response.status_code == 201
        body = response.json()
        assert body["title"] == "API Created Issue"
        assert "issue_key" in body

    def test_get_issue_endpoint(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="GET Endpoint Issue",
            assignee_id=roles_and_users["dev_user"].id,
        )
        client = _make_client(roles_and_users["dev_user"], test_tenant.id)
        response = client.get(f"/api/v1/issues/{issue.id}")
        assert response.status_code == 200
        assert response.json()["id"] == str(issue.id)

    def test_list_issues_endpoint(
        self, test_tenant, roles_and_users
    ):
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        response = client.get("/api/v1/issues")
        assert response.status_code == 200
        body = response.json()
        assert "items" in body
        assert "total" in body

    def test_put_issue_endpoint(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="Before PUT",
        )
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        response = client.put(f"/api/v1/issues/{issue.id}", json={"title": "After PUT"})
        assert response.status_code == 200
        assert response.json()["title"] == "After PUT"

    def test_delete_issue_endpoint(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="DELETE API Issue",
        )
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        response = client.delete(f"/api/v1/issues/{issue.id}")
        assert response.status_code == 204
        # Must 404 after deletion
        get_resp = client.get(f"/api/v1/issues/{issue.id}")
        assert get_resp.status_code == 404

    def test_post_comment_endpoint(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="Comment API Issue",
        )
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        response = client.post(
            f"/api/v1/issues/{issue.id}/comments",
            json={"comment_body": "API Comment", "is_internal": False},
        )
        assert response.status_code == 201

    def test_get_comments_endpoint(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="Comment List Issue",
        )
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        client.post(
            f"/api/v1/issues/{issue.id}/comments",
            json={"comment_body": "Listed Comment"},
        )
        response = client.get(f"/api/v1/issues/{issue.id}/comments")
        assert response.status_code == 200
        assert len(response.json()) >= 1

    def test_get_history_endpoint(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="History Endpoint Issue",
        )
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        response = client.get(f"/api/v1/issues/{issue.id}/history")
        assert response.status_code == 200
        assert isinstance(response.json(), list)

    def test_post_transition_endpoint(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, issue_workflow
    ):
        issue = _create_issue_direct(
            db_session, test_tenant.id, test_project["id"],
            roles_and_users["admin_user"], global_master_data, issue_workflow,
            title="Transition Endpoint Issue",
        )
        trans = db_session.query(WorkflowTransition).filter(
            WorkflowTransition.workflow_id == issue_workflow.id,
            WorkflowTransition.from_state_id == issue.current_state_id,
        ).first()
        assert trans is not None
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        response = client.post(
            f"/api/v1/issues/{issue.id}/transitions",
            json={"transition_id": str(trans.id)},
        )
        assert response.status_code == 200
        assert response.json()["current_state_id"] == str(trans.to_state_id)

    def test_full_bug_fixing_lifecycle_transitions_and_comment(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, bug_workflow
    ):
        """Full Bug lifecycle: New -> Triaged -> In Development -> Ready for QA -> QA Failed -> In Development -> Ready for QA -> Verified -> Closed -> Reopen -> Triaged."""
        mdo = {cat: opts[0] for cat, opts in global_master_data.items()}
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        create_resp = client.post(
            "/api/v1/issues",
            json={
                "title": "Lifecycle Endpoint Bug",
                "issue_category": "BUG",
                "issue_type_id": str(mdo["ISSUE_TYPE"].id),
                "priority_id": str(mdo["PRIORITY"].id),
                "severity_id": str(mdo["SEVERITY"].id),
                "steps_to_reproduce": "1. Open page\n2. Crash",
                "project_id": str(test_project["id"]),
                "workflow_id": str(bug_workflow.id),
            },
        )
        assert create_resp.status_code == 201
        bug_data = create_resp.json()
        bug_id = bug_data["id"]
        assert bug_data["status_name"] == "New"
        assert bug_data["status_category"] == "OPEN"

        def _exec_transition(trans_name: str, comment: str | None = None):
            cur = client.get(f"/api/v1/issues/{bug_id}").json()
            valid = client.get(
                f"/api/v1/workflows/{bug_workflow.id}/transitions/valid",
                params={"from_state_id": cur["current_state_id"]},
            ).json()
            match = next((t for t in valid if t["name"] == trans_name), None)
            assert match is not None, f"Transition '{trans_name}' not found from {cur['status_name']}"
            payload = {"transition_id": match["id"]}
            if comment is not None:
                payload["comment"] = comment
            resp = client.post(f"/api/v1/issues/{bug_id}/transitions", json=payload)
            assert resp.status_code == 200
            return resp.json()

        s1 = _exec_transition("Triage Bug")
        assert s1["status_name"] == "Triaged"

        s2 = _exec_transition("Start Fixing")
        assert s2["status_name"] == "In Development"

        s3 = _exec_transition("Submit to QA", comment="Root cause fixed")
        assert s3["status_name"] == "Ready for QA"

        comments = client.get(f"/api/v1/issues/{bug_id}/comments").json()
        assert any("Root cause fixed" in c["comment_body"] for c in comments)

        s4 = _exec_transition("QA Failed", comment="Still failing on edge case")
        assert s4["status_name"] == "In Development"

        _exec_transition("Submit to QA")
        s5 = _exec_transition("QA Verified")
        assert s5["status_name"] == "Verified"
        assert s5["status_category"] == "RESOLVED"

        s6 = _exec_transition("Close Bug")
        assert s6["status_name"] == "Closed"
        assert s6["status_category"] == "CLOSED"
        assert s6["closed_at"] is not None

        s7 = _exec_transition("Reopen Bug")
        assert s7["status_name"] == "Triaged"
        assert s7["closed_at"] is None

    def test_update_priority_and_assignee_records_human_readable_history(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, bug_workflow
    ):
        mdo = {cat: opts[0] for cat, opts in global_master_data.items()}
        priorities = global_master_data.get("PRIORITY", [])
        alt_priority = priorities[1] if len(priorities) > 1 else priorities[0]
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        create_resp = client.post(
            "/api/v1/issues",
            json={
                "title": "Human History Bug",
                "issue_category": "BUG",
                "issue_type_id": str(mdo["ISSUE_TYPE"].id),
                "priority_id": str(mdo["PRIORITY"].id),
                "severity_id": str(mdo["SEVERITY"].id),
                "steps_to_reproduce": "Steps",
                "project_id": str(test_project["id"]),
                "workflow_id": str(bug_workflow.id),
            },
        )
        assert create_resp.status_code == 201
        bug_id = create_resp.json()["id"]
        dev_user = roles_and_users["dev_user"]

        upd = client.put(
            f"/api/v1/issues/{bug_id}",
            json={
                "priority_id": str(alt_priority.id),
                "assignee_ids": [str(dev_user.id)],
                "assignee_id": str(dev_user.id),
            },
        )
        assert upd.status_code == 200

        history = client.get(f"/api/v1/issues/{bug_id}/history").json()
        prio_entries = [h for h in history if h["field_name"] == "priority_id"]
        if alt_priority.id != mdo["PRIORITY"].id:
            assert prio_entries and prio_entries[0]["new_value"] == alt_priority.display_name
        assignee_entries = [h for h in history if h["field_name"] == "assignee"]
        assert assignee_entries and "Dev User" in (assignee_entries[0]["new_value"] or "")

    def test_get_workflow_allowed_for_dev_with_issue_read(
        self, test_tenant, roles_and_users, bug_workflow
    ):
        client = _make_client(roles_and_users["dev_user"], test_tenant.id)
        resp = client.get(f"/api/v1/workflows/{bug_workflow.id}")
        assert resp.status_code == 200
        body = resp.json()
        assert body["id"] == str(bug_workflow.id)
        assert len(body["states"]) >= 1

    def test_multistep_approval_config_enforced_sequentially_on_bug_close(
        self, db_session, test_tenant, test_project, roles_and_users,
        global_master_data, bug_workflow
    ):
        """2-step ApprovalConfig (Step 1: Dev -> Step 2: Admin) gates Close Bug, blocks out-of-order decision, and auto-closes on final approval."""
        mdo = {cat: opts[0] for cat, opts in global_master_data.items()}
        admin_user = roles_and_users["admin_user"]
        dev_user = roles_and_users["dev_user"]
        admin_role = roles_and_users["admin_role"]
        dev_role = roles_and_users["dev_role"]

        hr_role = Role(
            id=uuid.uuid4(),
            tenant_id=test_tenant.id,
            role_name="HR",
            description="HR Approver",
            permissions={"issue:read": True},
            is_active=True,
        )
        db_session.add(hr_role)
        db_session.flush()
        hr_user = User(
            id=uuid.uuid4(),
            tenant_id=test_tenant.id,
            email=f"hr-p4-{uuid.uuid4().hex[:6]}@example.com",
            password_hash="dummy_hash",
            first_name="HR",
            last_name="Lead",
            role_id=hr_role.id,
            is_active=True,
            is_platform_admin=False,
        )
        db_session.add(hr_user)
        db_session.commit()

        cfg_id = None
        bug_id = None
        try:
            client = _make_client(admin_user, test_tenant.id)
            cfg_resp = client.post(
                "/api/v1/approval-configs",
                json={
                    "entity_type": "BUG",
                    "event_name": "close",
                    "approval_steps": [
                        {"step_order": 1, "rule_type": "ANY", "approver_role_ids": [str(hr_role.id)]},
                        {"step_order": 2, "rule_type": "ANY", "approver_role_ids": [str(admin_role.id)]},
                    ],
                },
            )
            assert cfg_resp.status_code == 201, cfg_resp.text
            cfg_id = cfg_resp.json()["id"]

            # Create bug as Admin & move to Verified
            create_resp = client.post(
                "/api/v1/issues",
                json={
                    "title": "Gated Close Bug",
                    "issue_category": "BUG",
                    "issue_type_id": str(mdo["ISSUE_TYPE"].id),
                    "priority_id": str(mdo["PRIORITY"].id),
                    "severity_id": str(mdo["SEVERITY"].id),
                    "steps_to_reproduce": "Steps",
                    "project_id": str(test_project["id"]),
                    "workflow_id": str(bug_workflow.id),
                    "assignee_id": str(dev_user.id),
                },
            )
            assert create_resp.status_code == 201
            bug_id = create_resp.json()["id"]

            for tr_name in ("Triage Bug", "Start Fixing", "Submit to QA", "QA Verified"):
                valid = client.get(f"/api/v1/issues/{bug_id}/transitions/valid").json()
                tr = next(t for t in valid if t["name"] == tr_name)
                assert client.post(f"/api/v1/issues/{bug_id}/transitions", json={"transition_id": tr["id"]}).status_code == 200

            # Now Close Bug should be flagged requires_approval with 2 steps
            valid_at_verified = client.get(f"/api/v1/issues/{bug_id}/transitions/valid").json()
            close_tr = next(t for t in valid_at_verified if t["name"] == "Close Bug")
            assert close_tr["requires_approval"] is True
            assert [s["approver_roles"][0] for s in close_tr["approval_steps"]] == ["HR", "Admin"]

            # Direct Close Bug transition blocked (400)
            blocked_resp = client.post(
                f"/api/v1/issues/{bug_id}/transitions",
                json={"transition_id": close_tr["id"]},
            )
            assert blocked_resp.status_code == 400

            # Tester/Dev submits approval request (grant issue:transition temporarily or request as admin -> wait: if Dev submits, Admin can approve Step 2!)
            dev_role.permissions = {**dev_role.permissions, "issue:transition": True}
            db_session.commit()
            dev_client = _make_client(dev_user, test_tenant.id)
            req_resp = dev_client.post(
                f"/api/v1/issues/{bug_id}/request-approval",
                json={"transition_id": close_tr["id"], "comment": "Ready to close"},
            )
            assert req_resp.status_code == 201, req_resp.text
            rows = req_resp.json()
            assert len(rows) == 2
            step1 = next(r for r in rows if r["step_order"] == 1)
            step2 = next(r for r in rows if r["step_order"] == 2)
            assert step1["is_current_step"] is True
            assert step2["is_current_step"] is False

            # Step 2 (Admin) cannot decide BEFORE Step 1 (HR)
            admin_client = _make_client(admin_user, test_tenant.id)
            early_step2 = admin_client.post(
                f"/api/v1/workflows/approvals/{step2['id']}/decision",
                json={"decision": "APPROVED"},
            )
            assert early_step2.status_code == 400
            assert "Step 1 must be approved" in early_step2.json()["detail"]

            # Step 1 (HR) approves -> bug stays Verified, Step 2 unlocks
            hr_client = _make_client(hr_user, test_tenant.id)
            inbox_hr = hr_client.get("/api/v1/workflows/approvals?status_filter=PENDING").json()
            hr_row = next(r for r in inbox_hr if r["id"] == step1["id"])
            assert hr_row["can_decide"] is True

            dec1 = hr_client.post(
                f"/api/v1/workflows/approvals/{step1['id']}/decision",
                json={"decision": "APPROVED", "decision_notes": "HR approved"},
            )
            assert dec1.status_code == 200
            assert dec1.json()["all_steps_approved"] is False

            bug_mid = _make_client(admin_user, test_tenant.id).get(f"/api/v1/issues/{bug_id}").json()
            assert bug_mid["status_name"] == "Verified"

            # Step 2 (Admin) approves -> auto-transitions bug to Closed!
            admin_client = _make_client(admin_user, test_tenant.id)
            dec2 = admin_client.post(
                f"/api/v1/workflows/approvals/{step2['id']}/decision",
                json={"decision": "APPROVED", "decision_notes": "Final sign-off"},
            )
            assert dec2.status_code == 200
            assert dec2.json()["all_steps_approved"] is True
            assert dec2.json()["batch_status"] == "APPROVED"

            bug_done = admin_client.get(f"/api/v1/issues/{bug_id}").json()
            assert bug_done["status_name"] == "Closed"
            assert bug_done["closed_at"] is not None
        finally:
            if bug_id:
                db_session.query(WorkflowApproval).filter(WorkflowApproval.issue_id == uuid.UUID(bug_id)).delete(synchronize_session=False)
                db_session.query(IssueHistory).filter(IssueHistory.issue_id == uuid.UUID(bug_id)).delete(synchronize_session=False)
                db_session.query(IssueComment).filter(IssueComment.issue_id == uuid.UUID(bug_id)).delete(synchronize_session=False)
                db_session.query(Issue).filter(Issue.id == uuid.UUID(bug_id)).delete(synchronize_session=False)
            if cfg_id:
                db_session.query(ApprovalConfig).filter(ApprovalConfig.id == uuid.UUID(cfg_id)).delete(synchronize_session=False)
            db_session.query(User).filter(User.id == hr_user.id).delete(synchronize_session=False)
            db_session.query(Role).filter(Role.id == hr_role.id).delete(synchronize_session=False)
            db_session.commit()

    def test_unauthenticated_request_rejected(self):
        """Without dependency override, hitting the real endpoint returns 401/422."""
        # Reset overrides for this test
        app.dependency_overrides.clear()
        client = TestClient(app, raise_server_exceptions=False)
        response = client.get("/api/v1/issues")
        assert response.status_code in (401, 403, 422)
