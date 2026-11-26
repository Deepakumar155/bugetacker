import uuid
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from sqlalchemy import text

from app.main import app
from core.database import SessionLocal
from models.user import User
from models.role import Role
from models.tenant import Tenant
from models.workflow import (
    Workflow,
    WorkflowState,
    WorkflowTransition,
    WorkflowApproval,
)
from schemas.workflow import (
    WorkflowEntityType,
    StateCategory,
    RuleType,
    WorkflowCreate,
    WorkflowUpdate,
    WorkflowStateCreate,
    WorkflowTransitionCreate,
    WorkflowApprovalSubmitRequest,
    ApprovalSubmissionStep,
    ApprovalDecisionRequest,
)
from services.workflow_service import (
    WorkflowService,
    WorkflowStateService,
    WorkflowTransitionService,
    WorkflowApprovalService,
)
from core.dependencies import get_current_user, get_current_tenant_id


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
        tenant_name="Phase 3 Workflow Tenant",
        slug=f"p3-wf-{uuid.uuid4().hex[:8]}",
        is_active=True,
    )
    db_session.add(tenant)
    db_session.commit()
    db_session.refresh(tenant)
    yield tenant

    # Cleanup
    db_session.rollback()
    db_session.query(WorkflowApproval).filter(WorkflowApproval.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.execute(text("DELETE FROM issues WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.execute(text("DELETE FROM projects WHERE tenant_id = :t"), {"t": str(tenant.id)})
    for wf in db_session.query(Workflow).filter(Workflow.tenant_id == tenant.id).all():
        wf.is_active = False
    db_session.commit()
    for wf in db_session.query(Workflow).filter(Workflow.tenant_id == tenant.id).all():
        db_session.delete(wf)
    db_session.delete(tenant)
    db_session.commit()


@pytest.fixture(scope="module")
def roles_and_users(db_session: Session, test_tenant: Tenant):
    # Create roles
    admin_role = Role(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        role_name="Admin",
        description="Tenant Admin",
        permissions={"admin": True, "workflow:manage": True},
        is_active=True,
    )
    dev_role = Role(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        role_name="Developer",
        description="Dev",
        permissions={"workflow:read": True},
        is_active=True,
    )
    manager_role = Role(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        role_name="Manager",
        description="Manager",
        permissions={"workflow:manage": True},
        is_active=True,
    )
    qa_role = Role(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        role_name="QA Lead",
        description="QA Lead",
        permissions={"workflow:manage": True},
        is_active=True,
    )
    superadmin_role = db_session.query(Role).filter(Role.tenant_id.is_(None)).first()
    db_session.add_all([admin_role, dev_role, manager_role, qa_role])
    db_session.commit()

    # Create users
    admin_user = User(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        email=f"admin-{uuid.uuid4().hex[:6]}@example.com",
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
        email=f"dev-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy_hash",
        first_name="Dev",
        last_name="User",
        role_id=dev_role.id,
        is_active=True,
        is_platform_admin=False,
    )
    approver1 = User(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        email=f"appr1-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy_hash",
        first_name="Approver",
        last_name="One",
        role_id=manager_role.id,
        is_active=True,
        is_platform_admin=False,
    )
    approver2 = User(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        email=f"appr2-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy_hash",
        first_name="Approver",
        last_name="Two",
        role_id=qa_role.id,
        is_active=True,
        is_platform_admin=False,
    )
    platform_admin = User(
        id=uuid.uuid4(),
        tenant_id=None,
        email=f"sysadmin-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy_hash",
        first_name="Platform",
        last_name="Admin",
        role_id=superadmin_role.id,
        is_active=True,
        is_platform_admin=True,
    )
    db_session.add_all([admin_user, dev_user, approver1, approver2, platform_admin])
    db_session.commit()

    users_map = {
        "admin_role": admin_role,
        "dev_role": dev_role,
        "manager_role": manager_role,
        "qa_role": qa_role,
        "admin_user": admin_user,
        "dev_user": dev_user,
        "approver1": approver1,
        "approver2": approver2,
        "platform_admin": platform_admin,
    }
    yield users_map

    # Cleanup
    db_session.rollback()
    db_session.query(WorkflowApproval).filter(WorkflowApproval.tenant_id == test_tenant.id).delete(synchronize_session=False)
    db_session.execute(text("DELETE FROM issues WHERE tenant_id = :t"), {"t": str(test_tenant.id)})
    db_session.execute(text("DELETE FROM projects WHERE tenant_id = :t"), {"t": str(test_tenant.id)})
    db_session.query(User).filter(User.tenant_id == test_tenant.id).delete(synchronize_session=False)
    db_session.query(Role).filter(Role.tenant_id == test_tenant.id).delete(synchronize_session=False)
    db_session.delete(platform_admin)
    db_session.commit()


# ==========================================
# 1. 3-Tier Workflow Resolution Tests
# ==========================================

def test_resolve_global_workflow(db_session: Session, test_tenant: Tenant):
    """Fallback to global default when no tenant or project override exists."""
    wf = WorkflowService.resolve_workflow(
        db=db_session,
        entity_type="ISSUE",
        tenant_id=test_tenant.id,
    )
    assert wf is not None
    assert wf.tenant_id is None
    assert wf.name == "Standard Issue Workflow"
    assert len(wf.states) == 5
    assert len(wf.transitions) == 6


def test_resolve_tenant_workflow_override(db_session: Session, test_tenant: Tenant, roles_and_users: dict):
    """Tenant workflow takes precedence over global default."""
    admin_user = roles_and_users["admin_user"]

    # Create tenant workflow
    wf_create = WorkflowCreate(
        name="Custom Tenant Issue Flow",
        entity_type=WorkflowEntityType.ISSUE,
        description="Custom workflow for tenant",
        is_default=True,
    )
    tenant_wf = WorkflowService.create_workflow(
        db=db_session,
        data=wf_create,
        current_user=admin_user,
        tenant_id=test_tenant.id,
    )
    # Add initial state
    WorkflowStateService.create_state(
        db=db_session,
        workflow_id=tenant_wf.id,
        data=WorkflowStateCreate(
            workflow_id=tenant_wf.id,
            name="Backlog",
            state_category=StateCategory.OPEN,
            is_initial=True,
            sort_order=1,
        ),
        current_user=admin_user,
    )
    # Activate
    WorkflowService.update_workflow(
        db=db_session,
        workflow_id=tenant_wf.id,
        data=WorkflowUpdate(is_active=True),
        current_user=admin_user,
    )

    # Resolution should return tenant workflow
    resolved = WorkflowService.resolve_workflow(
        db=db_session,
        entity_type="ISSUE",
        tenant_id=test_tenant.id,
    )
    assert resolved.id == tenant_wf.id
    assert resolved.tenant_id == test_tenant.id
    assert resolved.name == "Custom Tenant Issue Flow"


def test_resolve_project_workflow_override(db_session: Session, test_tenant: Tenant, roles_and_users: dict):
    """Project-level workflow override takes top priority."""
    admin_user = roles_and_users["admin_user"]
    fake_project_id = uuid.uuid4()

    proj_wf_create = WorkflowCreate(
        name="Project Specific Bug Flow",
        entity_type=WorkflowEntityType.BUG,
        project_id=fake_project_id,
        description="Project bug flow",
        is_default=True,
    )
    proj_wf = WorkflowService.create_workflow(
        db=db_session,
        data=proj_wf_create,
        current_user=admin_user,
        tenant_id=test_tenant.id,
    )
    WorkflowStateService.create_state(
        db=db_session,
        workflow_id=proj_wf.id,
        data=WorkflowStateCreate(
            workflow_id=proj_wf.id,
            name="Reported",
            state_category=StateCategory.OPEN,
            is_initial=True,
            sort_order=1,
        ),
        current_user=admin_user,
    )
    WorkflowService.update_workflow(
        db=db_session,
        workflow_id=proj_wf.id,
        data=WorkflowUpdate(is_active=True),
        current_user=admin_user,
    )

    # Resolve with project_id
    resolved = WorkflowService.resolve_workflow(
        db=db_session,
        entity_type="BUG",
        tenant_id=test_tenant.id,
        project_id=fake_project_id,
    )
    assert resolved.id == proj_wf.id
    assert resolved.project_id == fake_project_id

    # Resolve without project_id returns global bug workflow
    resolved_global = WorkflowService.resolve_workflow(
        db=db_session,
        entity_type="BUG",
        tenant_id=test_tenant.id,
    )
    assert resolved_global.tenant_id is None
    assert resolved_global.name == "Standard Bug Workflow"


# ==========================================
# 2. Workflow Activation Guard Tests
# ==========================================

def test_workflow_activation_fails_without_initial_state(db_session: Session, test_tenant: Tenant, roles_and_users: dict):
    """Activating a workflow with 0 initial states must be rejected."""
    admin_user = roles_and_users["admin_user"]
    wf = WorkflowService.create_workflow(
        db=db_session,
        data=WorkflowCreate(
            name="Empty States Flow",
            entity_type=WorkflowEntityType.TEST_RUN,
        ),
        current_user=admin_user,
        tenant_id=test_tenant.id,
    )

    with pytest.raises(HTTPException) as exc:
        WorkflowService.update_workflow(
            db=db_session,
            workflow_id=wf.id,
            data=WorkflowUpdate(is_active=True),
            current_user=admin_user,
        )
    assert exc.value.status_code == 400
    assert "must have exactly 1 initial state" in exc.value.detail


def test_cannot_have_multiple_initial_states(db_session: Session, test_tenant: Tenant, roles_and_users: dict):
    """Database and service prevent creating more than one initial state in a workflow."""
    admin_user = roles_and_users["admin_user"]
    wf = WorkflowService.create_workflow(
        db=db_session,
        data=WorkflowCreate(
            name="Multi Initial Test",
            entity_type=WorkflowEntityType.TEST_CASE,
        ),
        current_user=admin_user,
        tenant_id=test_tenant.id,
    )

    WorkflowStateService.create_state(
        db=db_session,
        workflow_id=wf.id,
        data=WorkflowStateCreate(
            workflow_id=wf.id,
            name="Draft",
            state_category=StateCategory.OPEN,
            is_initial=True,
        ),
        current_user=admin_user,
    )

    with pytest.raises(HTTPException) as exc:
        WorkflowStateService.create_state(
            db=db_session,
            workflow_id=wf.id,
            data=WorkflowStateCreate(
                workflow_id=wf.id,
                name="New Initial",
                state_category=StateCategory.OPEN,
                is_initial=True,
            ),
            current_user=admin_user,
        )
    assert exc.value.status_code == 400
    assert "already has an initial state" in exc.value.detail


# ==========================================
# 3. Transitions & State Containment Tests
# ==========================================

def test_transition_distinct_states_constraint(db_session: Session, test_tenant: Tenant, roles_and_users: dict):
    """Self-transition from state A to state A is prohibited."""
    admin_user = roles_and_users["admin_user"]
    wf = WorkflowService.create_workflow(
        db=db_session,
        data=WorkflowCreate(
            name="Self Trans Test",
            entity_type=WorkflowEntityType.ISSUE,
        ),
        current_user=admin_user,
        tenant_id=test_tenant.id,
    )
    s1 = WorkflowStateService.create_state(
        db=db_session,
        workflow_id=wf.id,
        data=WorkflowStateCreate(
            workflow_id=wf.id,
            name="State 1",
            state_category=StateCategory.OPEN,
            is_initial=True,
        ),
        current_user=admin_user,
    )

    with pytest.raises(ValueError):
        WorkflowTransitionCreate(
            workflow_id=wf.id,
            from_state_id=s1.id,
            to_state_id=s1.id,
            name="Self loop",
        )


def test_transition_cross_workflow_prohibited(db_session: Session, test_tenant: Tenant, roles_and_users: dict):
    """Transitions between states of different workflows must be rejected."""
    admin_user = roles_and_users["admin_user"]
    wf1 = WorkflowService.create_workflow(
        db=db_session,
        data=WorkflowCreate(name="WF 1", entity_type=WorkflowEntityType.ISSUE),
        current_user=admin_user,
        tenant_id=test_tenant.id,
    )
    wf2 = WorkflowService.create_workflow(
        db=db_session,
        data=WorkflowCreate(name="WF 2", entity_type=WorkflowEntityType.ISSUE),
        current_user=admin_user,
        tenant_id=test_tenant.id,
    )
    s1 = WorkflowStateService.create_state(
        db=db_session,
        workflow_id=wf1.id,
        data=WorkflowStateCreate(workflow_id=wf1.id, name="S1", state_category=StateCategory.OPEN, is_initial=True),
        current_user=admin_user,
    )
    s2 = WorkflowStateService.create_state(
        db=db_session,
        workflow_id=wf2.id,
        data=WorkflowStateCreate(workflow_id=wf2.id, name="S2", state_category=StateCategory.OPEN, is_initial=True),
        current_user=admin_user,
    )

    with pytest.raises(HTTPException) as exc:
        WorkflowTransitionService.create_transition(
            db=db_session,
            workflow_id=wf1.id,
            data=WorkflowTransitionCreate(
                workflow_id=wf1.id,
                from_state_id=s1.id,
                to_state_id=s2.id,
                name="Illegal Cross-WF Transition",
            ),
            current_user=admin_user,
        )
    assert exc.value.status_code == 400
    assert "does not belong to this workflow" in exc.value.detail


# ==========================================
# 4. Approvals & Quorum Tests
# ==========================================

def _get_or_create_test_issue(db: Session, tenant_id: uuid.UUID, user_id: uuid.UUID, wf_id: uuid.UUID, state_id: uuid.UUID) -> uuid.UUID:
    db.execute(text("UPDATE workflows SET is_active = true WHERE id = :wf"), {"wf": str(wf_id)})
    proj = db.execute(text("SELECT id FROM projects WHERE tenant_id = :t LIMIT 1"), {"t": str(tenant_id)}).fetchone()
    if not proj:
        proj_id = uuid.uuid4()
        db.execute(text("INSERT INTO projects (id, tenant_id, name, slug, settings, is_active, created_at, updated_at) VALUES (:id, :t, 'WF Project', :slug, '{}', true, now(), now())"),
                   {"id": str(proj_id), "t": str(tenant_id), "slug": f"P3-{proj_id.hex[:6].upper()}"})
    else:
        proj_id = proj[0]

    it = db.execute(text("SELECT id FROM master_data_options WHERE tenant_id IS NULL AND category='ISSUE_TYPE' LIMIT 1")).fetchone()
    pr = db.execute(text("SELECT id FROM master_data_options WHERE tenant_id IS NULL AND category='PRIORITY' LIMIT 1")).fetchone()

    next_num = db.execute(
        text("SELECT COALESCE(MAX(issue_number), 0) + 1 FROM issues WHERE tenant_id = :t AND project_id = :p"),
        {"t": str(tenant_id), "p": str(proj_id)}
    ).scalar()

    issue_id = uuid.uuid4()
    db.execute(text("""
        INSERT INTO issues (id, tenant_id, project_id, issue_category, issue_key, issue_number, title, issue_type_id, priority_id, workflow_id, current_state_id, reporter_id, is_deleted, created_at, updated_at)
        VALUES (:id, :t, :p, 'ISSUE', :key, :num, 'Approval Test Issue', :it, :pr, :wf, :st, :rep, false, now(), now())
    """), {
        "id": str(issue_id), "t": str(tenant_id), "p": str(proj_id), "key": f"WF-{issue_id.hex[:6].upper()}",
        "num": next_num,
        "it": str(it[0]), "pr": str(pr[0]), "wf": str(wf_id), "st": str(state_id), "rep": str(user_id)
    })
    db.commit()
    return issue_id


def test_approval_anti_self_approval_on_submit(db_session: Session, test_tenant: Tenant, roles_and_users: dict):
    """Submitter cannot be assigned as an approver."""
    dev_user = roles_and_users["dev_user"]
    admin_user = roles_and_users["admin_user"]

    # Setup workflow with approval transition
    wf = WorkflowService.create_workflow(
        db=db_session,
        data=WorkflowCreate(name="Approval WF", entity_type=WorkflowEntityType.ISSUE),
        current_user=admin_user,
        tenant_id=test_tenant.id,
    )
    s1 = WorkflowStateService.create_state(
        db=db_session,
        workflow_id=wf.id,
        data=WorkflowStateCreate(workflow_id=wf.id, name="Open", state_category=StateCategory.OPEN, is_initial=True),
        current_user=admin_user,
    )
    s2 = WorkflowStateService.create_state(
        db=db_session,
        workflow_id=wf.id,
        data=WorkflowStateCreate(workflow_id=wf.id, name="Approved", state_category=StateCategory.RESOLVED),
        current_user=admin_user,
    )
    trans = WorkflowTransitionService.create_transition(
        db=db_session,
        workflow_id=wf.id,
        data=WorkflowTransitionCreate(
            workflow_id=wf.id,
            from_state_id=s1.id,
            to_state_id=s2.id,
            name="Promote",
            requires_approval=True,
        ),
        current_user=admin_user,
    )

    # Submitter trying to assign themselves
    issue_id = _get_or_create_test_issue(db_session, test_tenant.id, dev_user.id, wf.id, s1.id)
    req = WorkflowApprovalSubmitRequest(
        transition_id=trans.id,
        issue_id=issue_id,
        steps=[
            ApprovalSubmissionStep(
                step_order=1,
                rule_type=RuleType.ANY,
                approver_user_id=dev_user.id,
            )
        ],
    )

    with pytest.raises(HTTPException) as exc:
        WorkflowApprovalService.submit_for_approval(
            db=db_session,
            data=req,
            current_user=dev_user,
            tenant_id=test_tenant.id,
        )
    assert exc.value.status_code == 400
    assert "Self-approval is prohibited" in exc.value.detail


def test_approval_quorum_any_supersedes_peers(db_session: Session, test_tenant: Tenant, roles_and_users: dict):
    """Under rule_type ANY, when one approver approves, other pending rows become SUPERSEDED."""
    admin_user = roles_and_users["admin_user"]
    dev_user = roles_and_users["dev_user"]
    appr1 = roles_and_users["approver1"]
    appr2 = roles_and_users["approver2"]

    # Setup workflow & transition
    wf = WorkflowService.create_workflow(
        db=db_session,
        data=WorkflowCreate(name="Quorum ANY WF", entity_type=WorkflowEntityType.ISSUE),
        current_user=admin_user,
        tenant_id=test_tenant.id,
    )
    s1 = WorkflowStateService.create_state(
        db=db_session,
        workflow_id=wf.id,
        data=WorkflowStateCreate(workflow_id=wf.id, name="Draft", state_category=StateCategory.OPEN, is_initial=True),
        current_user=admin_user,
    )
    s2 = WorkflowStateService.create_state(
        db=db_session,
        workflow_id=wf.id,
        data=WorkflowStateCreate(workflow_id=wf.id, name="Released", state_category=StateCategory.RESOLVED),
        current_user=admin_user,
    )
    trans = WorkflowTransitionService.create_transition(
        db=db_session,
        workflow_id=wf.id,
        data=WorkflowTransitionCreate(
            workflow_id=wf.id,
            from_state_id=s1.id,
            to_state_id=s2.id,
            name="Release Action",
            requires_approval=True,
        ),
        current_user=admin_user,
    )

    # Submit with two approvers under ANY rule
    issue_id = _get_or_create_test_issue(db_session, test_tenant.id, dev_user.id, wf.id, s1.id)
    req = WorkflowApprovalSubmitRequest(
        transition_id=trans.id,
        issue_id=issue_id,
        steps=[
            ApprovalSubmissionStep(step_order=1, rule_type=RuleType.ANY, approver_user_id=appr1.id),
            ApprovalSubmissionStep(step_order=1, rule_type=RuleType.ANY, approver_user_id=appr2.id),
        ],
    )
    approvals = WorkflowApprovalService.submit_for_approval(
        db=db_session,
        data=req,
        current_user=dev_user,
        tenant_id=test_tenant.id,
    )
    assert len(approvals) == 2
    row1 = next(r for r in approvals if r.approver_user_id == appr1.id)
    row2 = next(r for r in approvals if r.approver_user_id == appr2.id)

    # Approver 1 approves
    res = WorkflowApprovalService.process_decision(
        db=db_session,
        approval_id=row1.id,
        data=ApprovalDecisionRequest(decision="APPROVED", decision_notes="LGTM"),
        current_user=appr1,
    )
    assert res["decision"] == "APPROVED"
    assert res["all_steps_approved"] is True
    assert res["batch_status"] == "APPROVED"

    # Verify Approver 2 row became SUPERSEDED
    db_session.refresh(row2)
    assert row2.approval_status == "SUPERSEDED"


def test_approval_rejection_cancels_remaining_batch(db_session: Session, test_tenant: Tenant, roles_and_users: dict):
    """Rejection with notes marks row REJECTED and remaining pending rows CANCELLED."""
    admin_user = roles_and_users["admin_user"]
    dev_user = roles_and_users["dev_user"]
    appr1 = roles_and_users["approver1"]
    appr2 = roles_and_users["approver2"]

    wf = WorkflowService.create_workflow(
        db=db_session,
        data=WorkflowCreate(name="Rejection WF", entity_type=WorkflowEntityType.ISSUE),
        current_user=admin_user,
        tenant_id=test_tenant.id,
    )
    s1 = WorkflowStateService.create_state(
        db=db_session,
        workflow_id=wf.id,
        data=WorkflowStateCreate(workflow_id=wf.id, name="Pending", state_category=StateCategory.OPEN, is_initial=True),
        current_user=admin_user,
    )
    s2 = WorkflowStateService.create_state(
        db=db_session,
        workflow_id=wf.id,
        data=WorkflowStateCreate(workflow_id=wf.id, name="Done", state_category=StateCategory.RESOLVED),
        current_user=admin_user,
    )
    trans = WorkflowTransitionService.create_transition(
        db=db_session,
        workflow_id=wf.id,
        data=WorkflowTransitionCreate(
            workflow_id=wf.id,
            from_state_id=s1.id,
            to_state_id=s2.id,
            name="Signoff",
            requires_approval=True,
        ),
        current_user=admin_user,
    )

    issue_id = _get_or_create_test_issue(db_session, test_tenant.id, dev_user.id, wf.id, s1.id)
    req = WorkflowApprovalSubmitRequest(
        transition_id=trans.id,
        issue_id=issue_id,
        steps=[
            ApprovalSubmissionStep(step_order=1, rule_type=RuleType.ALL, approver_user_id=appr1.id),
            ApprovalSubmissionStep(step_order=2, rule_type=RuleType.ALL, approver_user_id=appr2.id),
        ],
    )
    approvals = WorkflowApprovalService.submit_for_approval(
        db=db_session,
        data=req,
        current_user=dev_user,
        tenant_id=test_tenant.id,
    )
    row1 = next(r for r in approvals if r.step_order == 1)
    row2 = next(r for r in approvals if r.step_order == 2)

    # Rejection without notes must fail
    with pytest.raises(HTTPException) as exc:
        WorkflowApprovalService.process_decision(
            db=db_session,
            approval_id=row1.id,
            data=ApprovalDecisionRequest(decision="REJECTED"),
            current_user=appr1,
        )
    assert exc.value.status_code == 400
    assert "mandatory when rejecting" in exc.value.detail

    # Rejection with notes
    res = WorkflowApprovalService.process_decision(
        db=db_session,
        approval_id=row1.id,
        data=ApprovalDecisionRequest(decision="REJECTED", decision_notes="Not acceptable in current sprint"),
        current_user=appr1,
    )
    assert res["decision"] == "REJECTED"
    assert res["batch_status"] == "REJECTED"

    # Step 2 row should now be CANCELLED
    db_session.refresh(row2)
    assert row2.approval_status == "CANCELLED"


# ==========================================
# 5. FastAPI TestClient API Endpoints Tests
# ==========================================

def test_api_resolve_and_list_workflows(test_tenant: Tenant, roles_and_users: dict):
    client = TestClient(app)
    admin_user = roles_and_users["admin_user"]

    app.dependency_overrides[get_current_tenant_id] = lambda: test_tenant.id
    app.dependency_overrides[get_current_user] = lambda: admin_user

    try:
        # Resolve ISSUE
        resp = client.get("/api/v1/workflows/resolve?entity_type=ISSUE")
        assert resp.status_code == 200
        data = resp.json()
        assert data["entity_type"] == "ISSUE"
        assert len(data["states"]) > 0

        # List workflows
        list_resp = client.get("/api/v1/workflows")
        assert list_resp.status_code == 200
        assert len(list_resp.json()) >= 2
    finally:
        app.dependency_overrides.clear()


def test_api_workflow_crud_and_transitions(test_tenant: Tenant, roles_and_users: dict):
    client = TestClient(app)
    admin_user = roles_and_users["admin_user"]

    app.dependency_overrides[get_current_tenant_id] = lambda: test_tenant.id
    app.dependency_overrides[get_current_user] = lambda: admin_user

    try:
        # 1. Create Workflow
        wf_resp = client.post(
            "/api/v1/workflows",
            json={
                "name": f"API Test Flow {uuid.uuid4().hex[:6]}",
                "entity_type": "TEST_RUN",
                "description": "API flow",
                "is_default": False,
            }
        )
        assert wf_resp.status_code == 201
        wf_data = wf_resp.json()
        wf_id = wf_data["id"]

        # 2. Add State 1 (Initial)
        s1_resp = client.post(
            f"/api/v1/workflows/{wf_id}/states",
            json={
                "workflow_id": wf_id,
                "name": "Queued",
                "state_category": "OPEN",
                "color_hex": "#6B7280",
                "is_initial": True,
                "sort_order": 1,
            }
        )
        assert s1_resp.status_code == 201
        s1_id = s1_resp.json()["id"]

        # 3. Add State 2 (Terminal)
        s2_resp = client.post(
            f"/api/v1/workflows/{wf_id}/states",
            json={
                "workflow_id": wf_id,
                "name": "Finished",
                "state_category": "CLOSED",
                "color_hex": "#10B981",
                "is_terminal": True,
                "sort_order": 2,
            }
        )
        assert s2_resp.status_code == 201
        s2_id = s2_resp.json()["id"]

        # 4. Create Transition
        t_resp = client.post(
            f"/api/v1/workflows/{wf_id}/transitions",
            json={
                "workflow_id": wf_id,
                "from_state_id": s1_id,
                "to_state_id": s2_id,
                "name": "Execute Run",
                "allowed_roles": ["Admin", "QA Lead"],
                "requires_approval": False,
            }
        )
        assert t_resp.status_code == 201
        t_id = t_resp.json()["id"]

        # 5. Query valid transitions from State 1
        valid_resp = client.get(f"/api/v1/workflows/{wf_id}/transitions/valid?from_state_id={s1_id}")
        assert valid_resp.status_code == 200
        valid_list = valid_resp.json()
        assert len(valid_list) == 1
        assert valid_list[0]["id"] == t_id

        # 6. Activate Workflow
        act_resp = client.put(f"/api/v1/workflows/{wf_id}", json={"is_active": True})
        assert act_resp.status_code == 200
        assert act_resp.json()["is_active"] is True

        # 7. Delete Active Workflow
        del_resp = client.delete(f"/api/v1/workflows/{wf_id}")
        assert del_resp.status_code == 204
    finally:
        app.dependency_overrides.clear()


def test_api_clone_global_workflow_for_tenant(db_session: Session, test_tenant: Tenant, roles_and_users):
    """Cloning a global workflow creates an active tenant copy with states and transitions, without mutating the global workflow."""
    admin_user = roles_and_users["admin_user"]
    global_bug_wf = db_session.query(Workflow).filter(
        Workflow.tenant_id.is_(None),
        Workflow.entity_type == "BUG",
    ).first()
    assert global_bug_wf is not None
    orig_state_count = len(global_bug_wf.states)
    orig_trans_count = len(global_bug_wf.transitions)

    app.dependency_overrides[get_current_tenant_id] = lambda: test_tenant.id
    app.dependency_overrides[get_current_user] = lambda: admin_user
    client = TestClient(app)

    try:
        clone_name = f"Custom Bug Flow {uuid.uuid4().hex[:6]}"
        resp = client.post(
            f"/api/v1/workflows/{global_bug_wf.id}/clone",
            json={"name": clone_name, "is_default": True},
        )
        assert resp.status_code == 201
        cloned = resp.json()
        assert cloned["name"] == clone_name
        assert cloned["tenant_id"] == str(test_tenant.id)
        assert cloned["entity_type"] == "BUG"
        assert cloned["is_active"] is True
        assert len(cloned["states"]) == orig_state_count
        assert len(cloned["transitions"]) == orig_trans_count

        # Verify cloned active workflow can be cleanly deleted
        del_resp = client.delete(f"/api/v1/workflows/{cloned['id']}")
        assert del_resp.status_code == 204
    finally:
        app.dependency_overrides.clear()


def test_api_default_workflow_switching_and_revert(db_session: Session, test_tenant: Tenant, roles_and_users):
    """Enforces single active default per scope, switches between custom workflows, and reverts to System Default cleanly."""
    admin_user = roles_and_users["admin_user"]
    global_bug_wf = db_session.query(Workflow).filter(
        Workflow.tenant_id.is_(None),
        Workflow.entity_type == "BUG",
        Workflow.is_active.is_(True),
    ).first()
    assert global_bug_wf is not None

    app.dependency_overrides[get_current_tenant_id] = lambda: test_tenant.id
    app.dependency_overrides[get_current_user] = lambda: admin_user
    client = TestClient(app)

    created_ids = []
    try:
        # 1. Verify /workflows/defaults starts on system defaults for all 4 entity types
        defs_resp = client.get("/api/v1/workflows/defaults")
        assert defs_resp.status_code == 200
        defs_map = {item["entity_type"]: item for item in defs_resp.json()}
        assert set(defs_map.keys()) == {"BUG", "ISSUE", "TEST_CASE", "TEST_RUN"}
        assert defs_map["BUG"]["is_system_default"] is True
        assert defs_map["BUG"]["workflow"]["id"] == str(global_bug_wf.id)

        # 2. Clone two custom BUG workflows; cloning second as default clears first's is_default
        wf1_resp = client.post(
            f"/api/v1/workflows/{global_bug_wf.id}/clone",
            json={"name": f"Custom Bug A {uuid.uuid4().hex[:5]}", "is_default": True},
        )
        assert wf1_resp.status_code == 201
        wf1 = wf1_resp.json()
        created_ids.append(wf1["id"])
        assert wf1["is_default"] is True

        wf2_resp = client.post(
            f"/api/v1/workflows/{global_bug_wf.id}/clone",
            json={"name": f"Custom Bug B {uuid.uuid4().hex[:5]}", "is_default": True},
        )
        assert wf2_resp.status_code == 201
        wf2 = wf2_resp.json()
        created_ids.append(wf2["id"])
        assert wf2["is_default"] is True

        # Check wf1 lost is_default flag and /defaults resolves wf2
        wf1_after = client.get(f"/api/v1/workflows/{wf1['id']}").json()
        assert wf1_after["is_default"] is False
        defs_after_clone = {item["entity_type"]: item for item in client.get("/api/v1/workflows/defaults").json()}
        assert defs_after_clone["BUG"]["is_system_default"] is False
        assert defs_after_clone["BUG"]["workflow"]["id"] == wf2["id"]

        # 3. Switch default back to wf1 via POST /{id}/set-default
        switch_resp = client.post(f"/api/v1/workflows/{wf1['id']}/set-default")
        assert switch_resp.status_code == 200
        assert switch_resp.json()["is_default"] is True
        wf2_after = client.get(f"/api/v1/workflows/{wf2['id']}").json()
        assert wf2_after["is_default"] is False

        # 4. Draft workflow without initial state cannot be set as default
        draft_resp = client.post(
            "/api/v1/workflows",
            json={"name": f"Empty Draft {uuid.uuid4().hex[:5]}", "entity_type": "BUG", "is_default": False},
        )
        assert draft_resp.status_code == 201
        draft_id = draft_resp.json()["id"]
        created_ids.append(draft_id)
        fail_default = client.post(f"/api/v1/workflows/{draft_id}/set-default")
        assert fail_default.status_code == 400

        # 5. Revert BUG back to Global System Default
        revert_resp = client.post(f"/api/v1/workflows/{global_bug_wf.id}/set-default")
        assert revert_resp.status_code == 200
        defs_reverted = {item["entity_type"]: item for item in client.get("/api/v1/workflows/defaults").json()}
        assert defs_reverted["BUG"]["is_system_default"] is True
        assert defs_reverted["BUG"]["workflow"]["id"] == str(global_bug_wf.id)

        resolved_bug = client.get("/api/v1/workflows/resolve?entity_type=BUG").json()
        assert resolved_bug["id"] == str(global_bug_wf.id)
    finally:
        for wid in created_ids:
            client.delete(f"/api/v1/workflows/{wid}")
        app.dependency_overrides.clear()


def test_api_workflows_and_states_bug_regressions(db_session: Session, test_tenant: Tenant, roles_and_users):
    """Covers non-default clone preservation, revert keeping active state, initial state swap, 409 conflict handling, and transition editing."""
    admin_user = roles_and_users["admin_user"]
    global_bug_wf = db_session.query(Workflow).filter(
        Workflow.tenant_id.is_(None),
        Workflow.entity_type == "BUG",
        Workflow.is_active.is_(True),
    ).first()
    assert global_bug_wf is not None

    app.dependency_overrides[get_current_tenant_id] = lambda: test_tenant.id
    app.dependency_overrides[get_current_user] = lambda: admin_user
    client = TestClient(app)

    created_ids = []
    try:
        # 1. Clone with is_default=False keeps System Default active & cloned workflow active (not default)
        non_def_name = f"Bug NonDefault {uuid.uuid4().hex[:5]}"
        clone_resp = client.post(
            f"/api/v1/workflows/{global_bug_wf.id}/clone",
            json={"name": non_def_name, "is_default": False},
        )
        assert clone_resp.status_code == 201
        non_def_wf = clone_resp.json()
        created_ids.append(non_def_wf["id"])
        assert non_def_wf["is_active"] is True
        assert non_def_wf["is_default"] is False

        defs_map = {item["entity_type"]: item for item in client.get("/api/v1/workflows/defaults").json()}
        assert defs_map["BUG"]["is_system_default"] is True
        assert defs_map["BUG"]["workflow"]["id"] == str(global_bug_wf.id)
        assert client.get("/api/v1/workflows/resolve?entity_type=BUG").json()["id"] == str(global_bug_wf.id)

        # 2. Duplicate workflow name returns 409 (not 500)
        dup_wf = client.post(
            "/api/v1/workflows",
            json={"name": non_def_name, "entity_type": "BUG", "is_default": False},
        )
        assert dup_wf.status_code == 409

        # 3. Switching default to non_def_wf blocks deactivating it (400), and reverting to System Default keeps it active
        assert client.post(f"/api/v1/workflows/{non_def_wf['id']}/set-default").status_code == 200
        deact_default = client.put(f"/api/v1/workflows/{non_def_wf['id']}", json={"is_active": False})
        assert deact_default.status_code == 400
        assert "Cannot deactivate the active default workflow" in deact_default.json()["detail"]

        revert_resp = client.post(f"/api/v1/workflows/{global_bug_wf.id}/set-default")
        assert revert_resp.status_code == 200
        after_revert = client.get(f"/api/v1/workflows/{non_def_wf['id']}").json()
        assert after_revert["is_default"] is False
        assert after_revert["is_active"] is True

        # 4. Initial state swap on existing workflow succeeds cleanly without 500
        states = non_def_wf["states"]
        assert len(states) >= 2
        orig_initial = next(s for s in states if s["is_initial"])
        other_state = next(s for s in states if not s["is_initial"])

        swap_resp = client.put(f"/api/v1/workflows/states/{other_state['id']}", json={"is_initial": True})
        assert swap_resp.status_code == 200
        assert swap_resp.json()["is_initial"] is True

        refreshed = client.get(f"/api/v1/workflows/{non_def_wf['id']}").json()["states"]
        assert next(s for s in refreshed if s["id"] == orig_initial["id"])["is_initial"] is False
        assert next(s for s in refreshed if s["id"] == other_state["id"])["is_initial"] is True

        # 5. Duplicate state name returns 409 (not 500)
        dup_state = client.post(
            f"/api/v1/workflows/{non_def_wf['id']}/states",
            json={
                "workflow_id": non_def_wf["id"],
                "name": orig_initial["name"],
                "state_category": "OPEN",
                "color_hex": "#3B82F6",
                "is_initial": False,
                "is_terminal": False,
                "sort_order": 99,
            },
        )
        assert dup_state.status_code == 409

        # 6. Transition edit + duplicate/self-loop guards
        transitions = non_def_wf["transitions"]
        assert len(transitions) >= 2
        tr = transitions[0]
        existing_other = transitions[1]

        dup_trans = client.post(
            f"/api/v1/workflows/{non_def_wf['id']}/transitions",
            json={
                "workflow_id": non_def_wf["id"],
                "from_state_id": tr["from_state_id"],
                "to_state_id": tr["to_state_id"],
                "name": "Duplicate Edge",
                "requires_approval": False,
            },
        )
        assert dup_trans.status_code == 409

        self_loop_upd = client.put(
            f"/api/v1/workflows/transitions/{tr['id']}",
            json={"to_state_id": tr["from_state_id"]},
        )
        assert self_loop_upd.status_code == 400

        dup_edge_upd = client.put(
            f"/api/v1/workflows/transitions/{tr['id']}",
            json={
                "from_state_id": existing_other["from_state_id"],
                "to_state_id": existing_other["to_state_id"],
            },
        )
        assert dup_edge_upd.status_code == 409

        valid_upd = client.put(
            f"/api/v1/workflows/transitions/{tr['id']}",
            json={"name": "Edited Transition Label", "requires_approval": True},
        )
        assert valid_upd.status_code == 200
        assert valid_upd.json()["name"] == "Edited Transition Label"
        assert valid_upd.json()["requires_approval"] is True
    finally:
        for wid in created_ids:
            client.delete(f"/api/v1/workflows/{wid}")
        app.dependency_overrides.clear()
