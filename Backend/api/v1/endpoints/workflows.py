from typing import Optional, List
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from core.access_scope import ensure_project_access
from core.database import get_db
from core.dependencies import (
    get_current_user,
    get_current_tenant_id,
    require_active_role,
    require_permission,
    require_any_permission,
)
from models.user import User
from services.audit_service import AuditService
from schemas.workflow import (
    WorkflowEntityType,
    WorkflowCreate,
    WorkflowUpdate,
    WorkflowCloneRequest,
    WorkflowResponse,
    WorkflowDefaultSummaryItem,
    WorkflowStateCreate,
    WorkflowStateUpdate,
    WorkflowStateResponse,
    WorkflowTransitionCreate,
    WorkflowTransitionUpdate,
    WorkflowTransitionResponse,
    WorkflowApprovalSubmitRequest,
    ApprovalDecisionRequest,
    ApprovalDecisionResponse,
    WorkflowApprovalResponse,
    WorkflowApprovalListItem,
)
from scripts.seed_baseline_data import ensure_default_workflows
from services.workflow_service import (
    WorkflowService,
    WorkflowStateService,
    WorkflowTransitionService,
    WorkflowApprovalService,
    is_user_allowed_for_transition,
)

router = APIRouter()


# ==========================================
# Workflows Endpoints
# ==========================================

@router.get(
    "/resolve",
    response_model=WorkflowResponse,
    summary="Resolve active workflow with 3-tier fallback"
)
def resolve_workflow(
    entity_type: WorkflowEntityType = Query(..., description="Entity type to resolve (ISSUE, BUG, TEST_CASE, TEST_RUN)"),
    project_id: Optional[UUID] = Query(None, description="Project ID for project override"),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_active_role),
    db: Session = Depends(get_db),
):
    """
    Resolves the effective workflow using 3-tier hierarchy:
    Project Override > Tenant Workflow > Global Default.
    """
    if project_id is not None:
        ensure_project_access(db, current_user, tenant_id, project_id)
    return WorkflowService.resolve_workflow(
        db=db,
        entity_type=entity_type.value,
        tenant_id=tenant_id,
        project_id=project_id,
    )


@router.get(
    "/defaults",
    response_model=List[WorkflowDefaultSummaryItem],
    summary="Get effective default workflow per entity type for current workspace",
)
def get_effective_default_workflows(
    project_id: Optional[UUID] = Query(None, description="Optional project ID for project override"),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(
        require_any_permission(
            "admin",
            "workflow:read",
            "workflow:manage",
            "issue:read",
            "issue:create",
            "issue:update",
            "issue:transition",
            "issue:comment",
            "issue:delete",
            "issue:manage",
            "test_case:read",
            "test_case:create",
            "test_case:update",
            "test_case:delete",
            "test_case:manage",
            "test_runs:read",
            "test_runs:create",
            "test_runs:update",
            "test_runs:execute",
            "test_runs:delete",
            "test:read",
            "test:write",
        )
    ),
    db: Session = Depends(get_db),
):
    if project_id is not None:
        ensure_project_access(db, current_user, tenant_id, project_id)
    effective_tenant = None if (current_user.is_platform_admin and not tenant_id) else tenant_id
    defaults = WorkflowService.get_effective_defaults(
        db=db,
        tenant_id=effective_tenant,
        project_id=project_id,
    )
    if len(defaults) < 4 and ensure_default_workflows(db):
        defaults = WorkflowService.get_effective_defaults(
            db=db,
            tenant_id=effective_tenant,
            project_id=project_id,
        )
    return defaults


@router.get(
    "",
    response_model=List[WorkflowResponse],
    summary="List workflows visible to current tenant"
)
def list_workflows(
    entity_type: Optional[WorkflowEntityType] = Query(None, description="Filter by entity type"),
    project_id: Optional[UUID] = Query(None, description="Filter by project ID"),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "workflow:read", "workflow:manage")),
    db: Session = Depends(get_db),
):
    if project_id is not None:
        ensure_project_access(db, current_user, tenant_id, project_id)
    items = WorkflowService.list_workflows(
        db=db,
        entity_type=entity_type.value if entity_type else None,
        tenant_id=tenant_id,
        project_id=project_id,
        current_user=current_user,
    )
    if not items and ensure_default_workflows(db):
        items = WorkflowService.list_workflows(
            db=db,
            entity_type=entity_type.value if entity_type else None,
            tenant_id=tenant_id,
            project_id=project_id,
            current_user=current_user,
        )
    return items


@router.get(
    "/approvals",
    response_model=List[WorkflowApprovalListItem],
    summary="List workflow approval requests for the workspace",
)
def list_workflow_approvals(
    status_filter: str = Query("PENDING", description="Filter by PENDING, APPROVED, REJECTED, or ALL"),
    issue_id: Optional[UUID] = Query(None, description="Optional filter by issue ID"),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_active_role),
    db: Session = Depends(get_db),
):
    return WorkflowApprovalService.list_approvals(
        db=db,
        tenant_id=tenant_id,
        current_user=current_user,
        status_filter=status_filter,
        issue_id=issue_id,
    )


@router.get(
    "/{workflow_id}",
    response_model=WorkflowResponse,
    summary="Get workflow by ID"
)
def get_workflow(
    workflow_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(
        require_any_permission(
            "admin",
            "workflow:read",
            "workflow:manage",
            "issue:read",
            "issue:create",
            "issue:update",
            "issue:transition",
            "issue:comment",
            "issue:delete",
            "issue:manage",
            "test_runs:read",
            "test_runs:create",
            "test_runs:update",
            "test_runs:execute",
            "test_case:read",
            "test_case:create",
            "test_case:update",
            "test_case:manage",
            "test:read",
            "test:write",
        )
    ),
    db: Session = Depends(get_db),
):
    wf = WorkflowService.get_workflow_by_id(db=db, workflow_id=workflow_id)
    if wf.tenant_id is not None and not current_user.is_platform_admin and wf.tenant_id != tenant_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cross-tenant access forbidden",
        )
    return wf


@router.post(
    "",
    response_model=WorkflowResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create workflow"
)
def create_workflow(
    data: WorkflowCreate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "workflow:create", "workflow:manage")),
    db: Session = Depends(get_db),
):
    wf = WorkflowService.create_workflow(
        db=db,
        data=data,
        current_user=current_user,
        tenant_id=tenant_id,
    )
    AuditService.log(
        db,
        action="workflow.created",
        scope="tenant",
        category="configuration",
        user=current_user,
        tenant_id=tenant_id,
        severity="info",
        entity_type="workflow",
        entity_id=wf.id,
        entity_name=wf.name,
        summary=f"Created workflow '{wf.name}' ({wf.entity_type})",
        new_values={"name": wf.name, "entity_type": wf.entity_type},
        status_code=201,
        commit=True,
    )
    return wf


@router.put(
    "/{workflow_id}",
    response_model=WorkflowResponse,
    summary="Update workflow"
)
def update_workflow(
    workflow_id: UUID,
    data: WorkflowUpdate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "workflow:update", "workflow:manage")),
    db: Session = Depends(get_db),
):
    wf = WorkflowService.update_workflow(
        db=db,
        workflow_id=workflow_id,
        data=data,
        current_user=current_user,
    )
    AuditService.log(
        db,
        action="workflow.updated",
        scope="tenant",
        category="configuration",
        user=current_user,
        tenant_id=tenant_id,
        severity="info",
        entity_type="workflow",
        entity_id=wf.id,
        entity_name=wf.name,
        summary=f"Updated workflow '{wf.name}'",
        new_values=data.model_dump(exclude_unset=True, mode="json"),
        status_code=200,
        commit=True,
    )
    return wf


@router.delete(
    "/{workflow_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete workflow"
)
def delete_workflow(
    workflow_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "workflow:delete", "workflow:manage")),
    db: Session = Depends(get_db),
):
    WorkflowService.delete_workflow(
        db=db,
        workflow_id=workflow_id,
        current_user=current_user,
    )
    AuditService.log(
        db,
        action="workflow.deleted",
        scope="tenant",
        category="configuration",
        user=current_user,
        tenant_id=tenant_id,
        severity="warning",
        entity_type="workflow",
        entity_id=workflow_id,
        summary=f"Deleted workflow {workflow_id}",
        status_code=204,
        commit=True,
    )
    return None


@router.post(
    "/{workflow_id}/clone",
    response_model=WorkflowResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Clone workflow (and its states & transitions) for current tenant"
)
def clone_workflow(
    workflow_id: UUID,
    data: WorkflowCloneRequest = WorkflowCloneRequest(),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "workflow:create", "workflow:manage")),
    db: Session = Depends(get_db),
):
    return WorkflowService.clone_for_tenant(
        db=db,
        workflow_id=workflow_id,
        data=data,
        current_user=current_user,
        tenant_id=tenant_id,
    )


@router.post(
    "/{workflow_id}/set-default",
    response_model=WorkflowResponse,
    summary="Set a workflow (custom or system default) as active default for current tenant",
)
def set_default_workflow(
    workflow_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "workflow:update", "workflow:manage")),
    db: Session = Depends(get_db),
):
    return WorkflowService.set_default_workflow(
        db=db,
        workflow_id=workflow_id,
        current_user=current_user,
        tenant_id=tenant_id,
    )


# ==========================================
# Workflow States Endpoints
# ==========================================

@router.post(
    "/{workflow_id}/states",
    response_model=WorkflowStateResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create state in workflow"
)
def create_state(
    workflow_id: UUID,
    data: WorkflowStateCreate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "workflow:create", "workflow:update", "workflow:manage")),
    db: Session = Depends(get_db),
):
    return WorkflowStateService.create_state(
        db=db,
        workflow_id=workflow_id,
        data=data,
        current_user=current_user,
    )


@router.put(
    "/states/{state_id}",
    response_model=WorkflowStateResponse,
    summary="Update workflow state"
)
def update_state(
    state_id: UUID,
    data: WorkflowStateUpdate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "workflow:update", "workflow:manage")),
    db: Session = Depends(get_db),
):
    return WorkflowStateService.update_state(
        db=db,
        state_id=state_id,
        data=data,
        current_user=current_user,
    )


@router.delete(
    "/states/{state_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete workflow state"
)
def delete_state(
    state_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "workflow:update", "workflow:manage")),
    db: Session = Depends(get_db),
):
    WorkflowStateService.delete_state(
        db=db,
        state_id=state_id,
        current_user=current_user,
    )
    return None


# ==========================================
# Workflow Transitions Endpoints
# ==========================================

@router.get(
    "/{workflow_id}/transitions/valid",
    response_model=List[WorkflowTransitionResponse],
    summary="Get valid transitions from a state"
)
def get_valid_transitions(
    workflow_id: UUID,
    from_state_id: UUID = Query(..., description="Current state ID"),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_active_role),
    db: Session = Depends(get_db),
):
    wf = WorkflowService.get_workflow_by_id(db=db, workflow_id=workflow_id)
    if wf.tenant_id is not None and not current_user.is_platform_admin and wf.tenant_id != tenant_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Workflow belongs to another workspace",
        )
    transitions = WorkflowTransitionService.get_valid_transitions(
        db=db,
        workflow_id=workflow_id,
        from_state_id=from_state_id,
    )
    return [
        WorkflowTransitionResponse.model_validate(tr).model_copy(
            update={"is_allowed": is_user_allowed_for_transition(current_user, tr)}
        )
        for tr in transitions
    ]


@router.post(
    "/{workflow_id}/transitions",
    response_model=WorkflowTransitionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create transition between states"
)
def create_transition(
    workflow_id: UUID,
    data: WorkflowTransitionCreate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "workflow:create", "workflow:update", "workflow:manage")),
    db: Session = Depends(get_db),
):
    return WorkflowTransitionService.create_transition(
        db=db,
        workflow_id=workflow_id,
        data=data,
        current_user=current_user,
    )


@router.put(
    "/transitions/{transition_id}",
    response_model=WorkflowTransitionResponse,
    summary="Update workflow transition"
)
def update_transition(
    transition_id: UUID,
    data: WorkflowTransitionUpdate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "workflow:update", "workflow:manage")),
    db: Session = Depends(get_db),
):
    return WorkflowTransitionService.update_transition(
        db=db,
        transition_id=transition_id,
        data=data,
        current_user=current_user,
    )


@router.delete(
    "/transitions/{transition_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete workflow transition"
)
def delete_transition(
    transition_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "workflow:update", "workflow:manage")),
    db: Session = Depends(get_db),
):
    WorkflowTransitionService.delete_transition(
        db=db,
        transition_id=transition_id,
        current_user=current_user,
    )
    return None


# ==========================================
# Workflow Approvals Endpoints
# ==========================================

@router.post(
    "/approvals/submit",
    response_model=List[WorkflowApprovalResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Submit issue or test run for workflow transition approval"
)
def submit_for_approval(
    data: WorkflowApprovalSubmitRequest,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_active_role),
    db: Session = Depends(get_db),
):
    return WorkflowApprovalService.submit_for_approval(
        db=db,
        data=data,
        current_user=current_user,
        tenant_id=tenant_id,
    )


@router.post(
    "/approvals/{approval_id}/decision",
    response_model=ApprovalDecisionResponse,
    summary="Submit approval decision (APPROVED or REJECTED)"
)
def process_approval_decision(
    approval_id: UUID,
    data: ApprovalDecisionRequest,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_active_role),
    db: Session = Depends(get_db),
):
    return WorkflowApprovalService.process_decision(
        db=db,
        approval_id=approval_id,
        data=data,
        current_user=current_user,
    )


@router.post(
    "/approvals/batches/{batch_id}/cancel",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Cancel approval batch"
)
def cancel_approval_batch(
    batch_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_active_role),
    db: Session = Depends(get_db),
):
    WorkflowApprovalService.cancel_batch(
        db=db,
        batch_id=batch_id,
        current_user=current_user,
    )
    return None


@router.get(
    "/approvals/batches/{batch_id}",
    response_model=List[WorkflowApprovalResponse],
    summary="Get all approval items in a batch"
)
def get_approval_batch(
    batch_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_active_role),
    db: Session = Depends(get_db),
):
    return WorkflowApprovalService.get_batch(
        db=db,
        batch_id=batch_id,
        current_user=current_user,
    )
