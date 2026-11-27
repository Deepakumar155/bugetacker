from typing import Optional, List, Dict, Any
from uuid import UUID, uuid4
from datetime import datetime, timezone
from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from core.dependencies import TENANT_ADMIN_ROLE_NAMES
from core.access_scope import (
    apply_issue_visibility_filter,
    ensure_issue_access,
    ensure_project_access,
    is_workspace_admin,
)
from models.user import User
from models.role import Role
from models.issue import Issue, IssueComment
from models.test_execution import TestRun
from models.workflow import (
    Workflow,
    WorkflowState,
    WorkflowTransition,
    WorkflowApproval,
)
from schemas.workflow import (
    WorkflowCreate,
    WorkflowUpdate,
    WorkflowCloneRequest,
    WorkflowStateCreate,
    WorkflowStateUpdate,
    WorkflowTransitionCreate,
    WorkflowTransitionUpdate,
    WorkflowApprovalSubmitRequest,
    ApprovalDecisionRequest,
)
from repositories.workflow_repository import (
    WorkflowRepository,
    WorkflowStateRepository,
    WorkflowTransitionRepository,
    WorkflowApprovalRepository,
)
from repositories.issue_repository import (
    IssueCommentRepository,
    IssueHistoryRepository,
)


def is_state_rule_allowed(
    state: Optional[WorkflowState],
    rule_key: str,
    default: Optional[bool] = None,
) -> bool:
    """
    Evaluate a state behavior rule (`allow_edit`, `allow_time_log`, `allow_test_run`,
    `allow_execution`, `allow_case_changes`) with backward-compatible defaults.
    """
    if not state:
        return True if default is None else default
    rules = getattr(state, "rules", None) or {}
    if rule_key in rules and rules[rule_key] is not None:
        return bool(rules[rule_key])
    if default is not None:
        return default
    if state.is_terminal or state.state_category == "CLOSED":
        return False
    if rule_key == "allow_execution" and (state.name or "").strip().lower() == "paused":
        return False
    return True


def ensure_state_rule(
    state: Optional[WorkflowState],
    rule_key: str,
    detail: str,
    default: Optional[bool] = None,
) -> None:
    """Raise 400 Bad Request when a workflow state's rule forbids the requested action."""
    if not is_state_rule_allowed(state, rule_key, default=default):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=detail,
        )


def _ensure_workflow_mutable(wf: Workflow, current_user: User) -> None:
    if wf.tenant_id is None and not current_user.is_platform_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot modify a global workflow directly. Clone it for your workspace first.",
        )
    if wf.tenant_id is not None and not current_user.is_platform_admin and wf.tenant_id != current_user.tenant_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cross-tenant modification forbidden",
        )


def is_user_allowed_for_transition(user: Optional[User], trans: WorkflowTransition) -> bool:
    """Return True when the user's role satisfies the transition's allowed_roles restriction."""
    if not trans.allowed_roles:
        return True
    if not user:
        return False
    if user.is_platform_admin:
        return True
    user_role = user.role
    if not user_role or not user_role.is_active:
        return False
    role_name_lower = (user_role.role_name or "").strip().lower()
    perms = user_role.permissions or {}
    if (
        role_name_lower in TENANT_ADMIN_ROLE_NAMES
        or perms.get("admin") is True
        or perms.get("*") is True
    ):
        return True
    allowed_normalized = {str(r).strip().lower() for r in trans.allowed_roles if str(r).strip()}
    role_id_lower = str(user_role.id).lower()
    return role_name_lower in allowed_normalized or role_id_lower in allowed_normalized


def _clear_sibling_defaults(
    db: Session,
    entity_type: str,
    tenant_id: Optional[UUID],
    project_id: Optional[UUID],
    exclude_id: Optional[UUID] = None,
) -> None:
    q = db.query(Workflow).filter(
        Workflow.entity_type == entity_type,
        Workflow.is_default.is_(True),
    )
    if tenant_id is None:
        q = q.filter(Workflow.tenant_id.is_(None))
    else:
        q = q.filter(Workflow.tenant_id == tenant_id)
    if project_id is None:
        q = q.filter(Workflow.project_id.is_(None))
    else:
        q = q.filter(Workflow.project_id == project_id)
    if exclude_id is not None:
        q = q.filter(Workflow.id != exclude_id)
    for sibling in q.all():
        sibling.is_default = False
    db.flush()


class WorkflowService:
    @staticmethod
    def resolve_workflow(
        db: Session,
        entity_type: str,
        tenant_id: Optional[UUID] = None,
        project_id: Optional[UUID] = None,
    ) -> Workflow:
        wf = WorkflowRepository.resolve_workflow(
            db=db,
            entity_type=entity_type,
            tenant_id=tenant_id,
            project_id=project_id,
        )
        if not wf:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"No active workflow found for entity type '{entity_type}'"
            )
        return wf

    @staticmethod
    def list_workflows(
        db: Session,
        entity_type: Optional[str] = None,
        tenant_id: Optional[UUID] = None,
        project_id: Optional[UUID] = None,
        current_user: Optional[User] = None,
    ) -> List[Workflow]:
        effective_tenant = None if (current_user and current_user.is_platform_admin and not tenant_id) else tenant_id
        return WorkflowRepository.list_workflows(
            db=db,
            entity_type=entity_type,
            tenant_id=effective_tenant,
            project_id=project_id,
            include_global=True,
        )

    @staticmethod
    def get_workflow_by_id(db: Session, workflow_id: UUID) -> Workflow:
        wf = WorkflowRepository.get_by_id(db, workflow_id)
        if not wf:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Workflow {workflow_id} not found"
            )
        return wf

    @staticmethod
    def create_workflow(
        db: Session,
        data: WorkflowCreate,
        current_user: User,
        tenant_id: Optional[UUID] = None,
    ) -> Workflow:
        target_tenant_id = tenant_id if not current_user.is_platform_admin else (tenant_id or None)

        if target_tenant_id is None and not current_user.is_platform_admin:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only Platform Administrators can create global workflows"
            )

        try:
            wf = WorkflowRepository.create_workflow(
                db=db,
                data=data,
                tenant_id=target_tenant_id,
            )
            if wf.is_default and wf.is_active:
                _clear_sibling_defaults(
                    db=db,
                    entity_type=wf.entity_type,
                    tenant_id=wf.tenant_id,
                    project_id=wf.project_id,
                    exclude_id=wf.id,
                )
                db.commit()
                db.refresh(wf)
            return wf
        except IntegrityError:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f'Workflow named "{data.name}" already exists in this scope',
            )

    @staticmethod
    def update_workflow(
        db: Session,
        workflow_id: UUID,
        data: WorkflowUpdate,
        current_user: User,
    ) -> Workflow:
        wf = WorkflowService.get_workflow_by_id(db, workflow_id)

        # Access check
        if wf.tenant_id is None and not current_user.is_platform_admin:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cannot modify a global workflow. Create a tenant-level or project-level workflow instead."
            )
        if wf.tenant_id is not None and not current_user.is_platform_admin and wf.tenant_id != current_user.tenant_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cross-tenant modification forbidden"
            )

        if data.is_active is False and wf.is_default and data.is_default is not False:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot deactivate the active default workflow. Switch the default workflow first.",
            )

        # Activation rule: Exactly one initial state required
        if data.is_active is True:
            initial_count = db.query(WorkflowState).filter(
                WorkflowState.workflow_id == workflow_id,
                WorkflowState.is_initial.is_(True)
            ).count()
            if initial_count != 1:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Cannot activate workflow: must have exactly 1 initial state (found {initial_count})"
                )

        if data.is_active is False and wf.is_default and data.is_default is None:
            wf.is_default = False

        will_be_active = data.is_active if data.is_active is not None else wf.is_active
        will_be_default = data.is_default if data.is_default is not None else wf.is_default

        if data.is_default is True and not will_be_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Activate this workflow (with an initial state) before setting it as default.",
            )

        if will_be_active and will_be_default:
            _clear_sibling_defaults(
                db=db,
                entity_type=wf.entity_type,
                tenant_id=wf.tenant_id,
                project_id=wf.project_id,
                exclude_id=wf.id,
            )

        try:
            return WorkflowRepository.update_workflow(db, wf, data)
        except IntegrityError:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f'Workflow named "{data.name or wf.name}" already exists in this scope',
            )

    @staticmethod
    def delete_workflow(
        db: Session,
        workflow_id: UUID,
        current_user: User,
    ) -> None:
        wf = WorkflowService.get_workflow_by_id(db, workflow_id)
        if wf.tenant_id is None and not current_user.is_platform_admin:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cannot delete a global system workflow"
            )
        if wf.tenant_id is not None and not current_user.is_platform_admin and wf.tenant_id != current_user.tenant_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cross-tenant deletion forbidden"
            )
        try:
            WorkflowRepository.delete_workflow(db, wf)
        except IntegrityError:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cannot delete workflow while it is referenced by existing issues, test cases, or test runs",
            )

    @staticmethod
    def clone_for_tenant(
        db: Session,
        workflow_id: UUID,
        data: WorkflowCloneRequest,
        current_user: User,
        tenant_id: UUID,
    ) -> Workflow:
        src = WorkflowService.get_workflow_by_id(db, workflow_id)

        if src.tenant_id is not None and not current_user.is_platform_admin and src.tenant_id != tenant_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cross-tenant cloning forbidden",
            )

        target_name = (data.name or f"{src.name} (Custom)").strip()
        conflict_q = db.query(Workflow).filter(
            Workflow.tenant_id == tenant_id,
            Workflow.name == target_name,
        )
        if data.project_id is None:
            conflict_q = conflict_q.filter(Workflow.project_id.is_(None))
        else:
            conflict_q = conflict_q.filter(Workflow.project_id == data.project_id)

        if conflict_q.first():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f'Workflow named "{target_name}" already exists in this scope',
            )

        cloned_wf = Workflow(
            tenant_id=tenant_id,
            project_id=data.project_id,
            name=target_name,
            entity_type=src.entity_type,
            description=data.description if data.description is not None else src.description,
            is_default=data.is_default,
            is_active=False,
        )
        db.add(cloned_wf)
        db.flush()

        state_id_map: Dict[UUID, UUID] = {}
        sorted_states = sorted(src.states or [], key=lambda s: s.sort_order)
        for st in sorted_states:
            new_state = WorkflowState(
                workflow_id=cloned_wf.id,
                name=st.name,
                state_category=st.state_category,
                color_hex=st.color_hex,
                is_initial=st.is_initial,
                is_terminal=st.is_terminal,
                sort_order=st.sort_order,
                rules=dict(getattr(st, "rules", None) or {}),
            )
            db.add(new_state)
            db.flush()
            state_id_map[st.id] = new_state.id

        for tr in src.transitions or []:
            mapped_from = state_id_map.get(tr.from_state_id)
            mapped_to = state_id_map.get(tr.to_state_id)
            if mapped_from and mapped_to and mapped_from != mapped_to:
                db.add(
                    WorkflowTransition(
                        workflow_id=cloned_wf.id,
                        from_state_id=mapped_from,
                        to_state_id=mapped_to,
                        name=tr.name,
                        allowed_roles=list(tr.allowed_roles or []),
                        required_fields=list(tr.required_fields or []),
                        requires_approval=tr.requires_approval,
                        requires_time_log=getattr(tr, "requires_time_log", False),
                        approval_rules=dict(tr.approval_rules or {}),
                    )
                )
        db.flush()

        initial_count = sum(1 for s in sorted_states if s.is_initial)
        if initial_count == 1:
            cloned_wf.is_active = True

        if cloned_wf.is_active and cloned_wf.is_default:
            _clear_sibling_defaults(
                db=db,
                entity_type=cloned_wf.entity_type,
                tenant_id=tenant_id,
                project_id=data.project_id,
                exclude_id=cloned_wf.id,
            )

        db.commit()
        return WorkflowService.get_workflow_by_id(db, cloned_wf.id)

    @staticmethod
    def get_effective_defaults(
        db: Session,
        tenant_id: Optional[UUID],
        project_id: Optional[UUID] = None,
    ) -> List[Dict[str, Any]]:
        results: List[Dict[str, Any]] = []
        for et in ("BUG", "ISSUE", "TEST_CASE", "TEST_RUN"):
            wf = WorkflowRepository.resolve_workflow(
                db=db,
                entity_type=et,
                tenant_id=tenant_id,
                project_id=project_id,
            )
            if wf:
                results.append(
                    {
                        "entity_type": et,
                        "is_system_default": wf.tenant_id is None,
                        "workflow": wf,
                    }
                )
        return results

    @staticmethod
    def set_default_workflow(
        db: Session,
        workflow_id: UUID,
        current_user: User,
        tenant_id: UUID,
    ) -> Workflow:
        wf = WorkflowService.get_workflow_by_id(db, workflow_id)

        if wf.tenant_id is not None and not current_user.is_platform_admin and wf.tenant_id != tenant_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cross-tenant modification forbidden",
            )

        if wf.tenant_id is None:
            if not wf.is_active:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Cannot set an inactive system workflow as default",
                )
            tenant_wfs = db.query(Workflow).filter(
                Workflow.tenant_id == tenant_id,
                Workflow.project_id.is_(None),
                Workflow.entity_type == wf.entity_type,
            ).all()
            for tw in tenant_wfs:
                tw.is_default = False
            db.commit()
            return WorkflowService.get_workflow_by_id(db, wf.id)

        initial_count = db.query(WorkflowState).filter(
            WorkflowState.workflow_id == wf.id,
            WorkflowState.is_initial.is_(True),
        ).count()
        if initial_count != 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot set workflow as default: must have exactly 1 initial state (found {initial_count})",
            )

        _clear_sibling_defaults(
            db=db,
            entity_type=wf.entity_type,
            tenant_id=wf.tenant_id,
            project_id=wf.project_id,
            exclude_id=wf.id,
        )
        wf.is_active = True
        wf.is_default = True
        db.commit()
        return WorkflowService.get_workflow_by_id(db, wf.id)


class WorkflowStateService:
    @staticmethod
    def create_state(
        db: Session,
        workflow_id: UUID,
        data: WorkflowStateCreate,
        current_user: User,
    ) -> WorkflowState:
        wf = WorkflowService.get_workflow_by_id(db, workflow_id)
        _ensure_workflow_mutable(wf, current_user)

        if data.is_initial:
            existing_initial = WorkflowStateRepository.get_initial_state(db, workflow_id)
            if existing_initial:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Workflow already has an initial state ('{existing_initial.name}')"
                )

        try:
            return WorkflowStateRepository.create_state(db, workflow_id, data)
        except IntegrityError:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f'State "{data.name}" already exists in this workflow',
            )

    @staticmethod
    def update_state(
        db: Session,
        state_id: UUID,
        data: WorkflowStateUpdate,
        current_user: User,
    ) -> WorkflowState:
        state = WorkflowStateRepository.get_by_id(db, state_id)
        if not state:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="State not found")

        wf = state.workflow
        _ensure_workflow_mutable(wf, current_user)

        if wf.is_active and state.is_initial and data.is_initial is False:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot remove initial flag from an active workflow's initial state"
            )

        was_active_swap = False
        if data.is_initial is True and not state.is_initial:
            existing_initial = WorkflowStateRepository.get_initial_state(db, state.workflow_id)
            if existing_initial and existing_initial.id != state.id:
                if wf.is_active:
                    # Pause activation inside the same transaction so the FOR EACH ROW initial-state
                    # trigger and partial unique index can both stay satisfied during the swap.
                    wf.is_active = False
                    db.flush()
                    was_active_swap = True
                existing_initial.is_initial = False
                db.flush()

        try:
            updated = WorkflowStateRepository.update_state(db, state, data)
            if was_active_swap:
                wf.is_active = True
                db.commit()
                db.refresh(updated)
            return updated
        except IntegrityError:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f'State "{data.name or state.name}" already exists in this workflow',
            )

    @staticmethod
    def delete_state(
        db: Session,
        state_id: UUID,
        current_user: User,
    ) -> None:
        state = WorkflowStateRepository.get_by_id(db, state_id)
        if not state:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="State not found")

        wf = state.workflow
        _ensure_workflow_mutable(wf, current_user)

        if wf.is_active and state.is_initial:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot delete initial state of an active workflow"
            )

        try:
            WorkflowStateRepository.delete_state(db, state)
        except IntegrityError:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cannot delete state because it is in use by existing items or transitions",
            )


class WorkflowTransitionService:
    @staticmethod
    def create_transition(
        db: Session,
        workflow_id: UUID,
        data: WorkflowTransitionCreate,
        current_user: User,
    ) -> WorkflowTransition:
        wf = WorkflowService.get_workflow_by_id(db, workflow_id)
        _ensure_workflow_mutable(wf, current_user)

        from_state = WorkflowStateRepository.get_by_id(db, data.from_state_id)
        to_state = WorkflowStateRepository.get_by_id(db, data.to_state_id)

        if not from_state or from_state.workflow_id != workflow_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="from_state_id does not belong to this workflow")
        if not to_state or to_state.workflow_id != workflow_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="to_state_id does not belong to this workflow")

        try:
            return WorkflowTransitionRepository.create_transition(db, workflow_id, data)
        except IntegrityError:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A transition between these two states already exists in this workflow",
            )

    @staticmethod
    def get_valid_transitions(
        db: Session,
        workflow_id: UUID,
        from_state_id: UUID,
    ) -> List[WorkflowTransition]:
        return WorkflowTransitionRepository.get_valid_transitions(db, workflow_id, from_state_id)

    @staticmethod
    def update_transition(
        db: Session,
        transition_id: UUID,
        data: WorkflowTransitionUpdate,
        current_user: User,
    ) -> WorkflowTransition:
        trans = WorkflowTransitionRepository.get_by_id(db, transition_id)
        if not trans:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transition not found")

        wf = trans.workflow
        _ensure_workflow_mutable(wf, current_user)

        if data.from_state_id is not None:
            from_state = WorkflowStateRepository.get_by_id(db, data.from_state_id)
            if not from_state or from_state.workflow_id != trans.workflow_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="from_state_id does not belong to this workflow",
                )
        if data.to_state_id is not None:
            to_state = WorkflowStateRepository.get_by_id(db, data.to_state_id)
            if not to_state or to_state.workflow_id != trans.workflow_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="to_state_id does not belong to this workflow",
                )

        effective_from = data.from_state_id or trans.from_state_id
        effective_to = data.to_state_id or trans.to_state_id
        if effective_from == effective_to:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="From State and To State must be different",
            )

        try:
            return WorkflowTransitionRepository.update_transition(db, trans, data)
        except IntegrityError:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A transition between these two states already exists in this workflow",
            )

    @staticmethod
    def delete_transition(
        db: Session,
        transition_id: UUID,
        current_user: User,
    ) -> None:
        trans = WorkflowTransitionRepository.get_by_id(db, transition_id)
        if not trans:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transition not found")

        wf = trans.workflow
        _ensure_workflow_mutable(wf, current_user)

        try:
            WorkflowTransitionRepository.delete_transition(db, trans)
        except IntegrityError:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cannot delete transition because it is referenced by existing workflow approvals",
            )


class WorkflowApprovalService:
    @staticmethod
    def submit_for_approval(
        db: Session,
        data: WorkflowApprovalSubmitRequest,
        current_user: User,
        tenant_id: UUID,
    ) -> List[WorkflowApproval]:
        """
        Submits an issue or test run for ordered multi-step approval.
        Mints a single approval_batch_id grouping all rows for this submission cycle.
        """
        trans = WorkflowTransitionRepository.get_by_id(db, data.transition_id)
        if not trans:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transition not found")
        if not trans.requires_approval:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="This transition does not require approval")
        if not is_user_allowed_for_transition(current_user, trans):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Your role is not allowed to initiate this transition")

        if data.issue_id:
            issue = (
                db.query(Issue)
                .filter(Issue.id == data.issue_id, Issue.tenant_id == tenant_id, Issue.is_deleted.is_(False))
                .first()
            )
            if not issue:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue not found")
            ensure_issue_access(db, current_user, tenant_id, issue)
            if issue.workflow_id != trans.workflow_id or issue.current_state_id != trans.from_state_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Transition does not match the issue's workflow or current state",
                )
            existing_pending = (
                db.query(WorkflowApproval.id)
                .filter(
                    WorkflowApproval.tenant_id == tenant_id,
                    WorkflowApproval.issue_id == data.issue_id,
                    WorkflowApproval.transition_id == data.transition_id,
                    WorkflowApproval.approval_status == "PENDING",
                )
                .first()
            )
            if existing_pending:
                raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An approval batch is already pending for this transition")

        if data.test_run_id:
            run = (
                db.query(TestRun)
                .filter(TestRun.id == data.test_run_id, TestRun.tenant_id == tenant_id, TestRun.is_deleted.is_(False))
                .first()
            )
            if not run:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Test run not found")
            ensure_project_access(db, current_user, tenant_id, run.project_id)
            if run.workflow_id != trans.workflow_id or run.current_state_id != trans.from_state_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Transition does not match the test run's workflow or current state",
                )
            existing_pending = (
                db.query(WorkflowApproval.id)
                .filter(
                    WorkflowApproval.tenant_id == tenant_id,
                    WorkflowApproval.test_run_id == data.test_run_id,
                    WorkflowApproval.transition_id == data.transition_id,
                    WorkflowApproval.approval_status == "PENDING",
                )
                .first()
            )
            if existing_pending:
                raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An approval batch is already pending for this transition")

        batch_id = uuid4()
        rows: List[WorkflowApproval] = []

        for step in data.steps:
            # Enforce separation of duties (prohibit self-approval)
            if step.approver_user_id and step.approver_user_id == current_user.id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Self-approval is prohibited: submitter cannot be an assigned approver"
                )
            if step.approver_user_id:
                u_ok = db.query(User.id).filter(User.id == step.approver_user_id, User.tenant_id == tenant_id, User.is_active.is_(True)).first()
                if not u_ok:
                    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Approver user not found in this workspace")
            if step.approver_role_id:
                r_ok = db.query(Role.id).filter(Role.id == step.approver_role_id, Role.tenant_id == tenant_id, Role.is_active.is_(True)).first()
                if not r_ok:
                    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Approver role not found or inactive in this workspace")

            row = WorkflowApproval(
                tenant_id=tenant_id,
                approval_batch_id=batch_id,
                issue_id=data.issue_id,
                test_run_id=data.test_run_id,
                transition_id=data.transition_id,
                step_order=step.step_order,
                rule_type=step.rule_type.value,
                approver_role_id=step.approver_role_id,
                approver_user_id=step.approver_user_id,
                submitter_id=current_user.id,
                approval_status="PENDING",
            )
            rows.append(row)

        return WorkflowApprovalRepository.create_batch(db, rows)

    @staticmethod
    def process_decision(
        db: Session,
        approval_id: UUID,
        data: ApprovalDecisionRequest,
        current_user: User,
    ) -> Dict[str, Any]:
        """
        Processes an approver's decision (APPROVED or REJECTED) with quorum evaluation.
        Returns outcome details and whether the entire workflow transition should now execute.
        """
        row = WorkflowApprovalRepository.get_by_id(db, approval_id)
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Approval request not found")

        if row.approval_status != "PENDING":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Approval request is already in status '{row.approval_status}'"
            )

        # Check permission: User must be designated approver or hold active approver role
        is_direct_user = row.approver_user_id == current_user.id
        is_role_holder = bool(
            row.approver_role_id
            and current_user.role_id == row.approver_role_id
            and current_user.role
            and current_user.role.is_active
        )

        if not (is_direct_user or is_role_holder or current_user.is_platform_admin):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to make a decision on this approval request"
            )

        # Separation of duties: Submitter cannot approve their own item
        if current_user.id == row.submitter_id and not current_user.is_platform_admin:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Separation of duties violation: Submitter cannot approve their own submission"
            )

        # Sequential ordering enforcement: prior steps must finish before later steps can decide
        prior_pending = (
            db.query(WorkflowApproval)
            .filter(
                WorkflowApproval.approval_batch_id == row.approval_batch_id,
                WorkflowApproval.step_order < row.step_order,
                WorkflowApproval.approval_status == "PENDING",
            )
            .order_by(WorkflowApproval.step_order.asc())
            .first()
        )
        if prior_pending:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Step {prior_pending.step_order} must be approved before Step {row.step_order} can decide",
            )

        # 1. Process Rejection
        if data.decision == "REJECTED":
            if not data.decision_notes:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Decision notes are mandatory when rejecting an approval request"
                )
            decided_row = WorkflowApprovalRepository.record_decision(
                db=db,
                approval_row=row,
                status_value="REJECTED",
                user_id=current_user.id,
                notes=data.decision_notes,
            )
            # Cancel all other pending rows in this batch
            WorkflowApprovalRepository.mark_batch_cancelled(db, row.approval_batch_id)

            return {
                "decision": "REJECTED",
                "batch_id": row.approval_batch_id,
                "all_steps_approved": False,
                "batch_status": "REJECTED",
                "approval": decided_row,
            }

        # 2. Process Approval
        decided_row = WorkflowApprovalRepository.record_decision(
            db=db,
            approval_row=row,
            status_value="APPROVED",
            user_id=current_user.id,
            notes=data.decision_notes,
        )

        batch_rows = WorkflowApprovalRepository.get_batch(db, row.approval_batch_id)

        # Handle ANY quorum: Mark other pending rows in this step as SUPERSEDED
        if row.rule_type == "ANY":
            WorkflowApprovalRepository.mark_step_peers_superseded(
                db=db,
                batch_id=row.approval_batch_id,
                step_order=row.step_order,
                exclude_id=row.id,
            )
            # Refresh batch rows
            batch_rows = WorkflowApprovalRepository.get_batch(db, row.approval_batch_id)

        # Check if entire batch is fully approved
        # A batch is fully approved when all steps have satisfied their quorum and NO rows are PENDING
        has_pending = any(r.approval_status == "PENDING" for r in batch_rows)
        has_rejection = any(r.approval_status == "REJECTED" for r in batch_rows)

        all_steps_approved = (not has_pending) and (not has_rejection)

        # Auto-execute issue transition when all approval steps complete
        if all_steps_approved and row.issue_id:
            issue = (
                db.query(Issue)
                .filter(
                    Issue.id == row.issue_id,
                    Issue.tenant_id == row.tenant_id,
                    Issue.is_deleted.is_(False),
                )
                .first()
            )
            trans = WorkflowTransitionRepository.get_by_id(db, row.transition_id)
            if issue and trans and issue.current_state_id == trans.from_state_id:
                from_state = WorkflowStateRepository.get_by_id(db, trans.from_state_id)
                to_state = WorkflowStateRepository.get_by_id(db, trans.to_state_id)
                issue.current_state_id = trans.to_state_id
                if to_state and to_state.state_category == "CLOSED":
                    issue.closed_at = datetime.now(timezone.utc)
                elif from_state and from_state.state_category == "CLOSED":
                    issue.closed_at = None
                db.commit()
                db.refresh(issue)

                from_label = from_state.name if from_state else None
                to_label = to_state.name if to_state else None
                IssueHistoryRepository.record_change(
                    db=db,
                    tenant_id=row.tenant_id,
                    issue_id=issue.id,
                    changed_by_user_id=current_user.id,
                    field_name="current_state_id",
                    old_value=from_label,
                    new_value=to_label,
                )
                note_text = (
                    data.decision_notes.strip()
                    if data.decision_notes and data.decision_notes.strip()
                    else "All approval steps completed."
                )
                IssueCommentRepository.create(
                    db,
                    IssueComment(
                        tenant_id=row.tenant_id,
                        issue_id=issue.id,
                        user_id=current_user.id,
                        comment_body=f"[Approved & Transitioned: {trans.name} ({from_label or ''} → {to_label or ''})] {note_text}",
                        is_internal=False,
                    ),
                )

        if all_steps_approved and row.test_run_id:
            run = (
                db.query(TestRun)
                .filter(
                    TestRun.id == row.test_run_id,
                    TestRun.tenant_id == row.tenant_id,
                    TestRun.is_deleted.is_(False),
                )
                .first()
            )
            trans = WorkflowTransitionRepository.get_by_id(db, row.transition_id)
            if run and trans and run.current_state_id == trans.from_state_id:
                run.current_state_id = trans.to_state_id
                db.commit()
                db.refresh(run)

        return {
            "decision": "APPROVED",
            "batch_id": row.approval_batch_id,
            "all_steps_approved": all_steps_approved,
            "batch_status": "APPROVED" if all_steps_approved else "IN_PROGRESS",
            "approval": decided_row,
        }

    @staticmethod
    def cancel_batch(
        db: Session,
        batch_id: UUID,
        current_user: User,
    ) -> None:
        batch_rows = WorkflowApprovalRepository.get_batch(db, batch_id)
        if not batch_rows:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Approval batch not found")

        first_row = batch_rows[0]
        is_tenant_admin = bool(
            is_workspace_admin(current_user)
            and current_user.tenant_id == first_row.tenant_id
        )
        # Only submitter, tenant admin, or platform admin can cancel
        if not (current_user.is_platform_admin or is_tenant_admin or current_user.id == first_row.submitter_id):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the submitter or administrator can cancel this approval")

        WorkflowApprovalRepository.mark_batch_cancelled(db, batch_id)

    @staticmethod
    def get_batch(
        db: Session,
        batch_id: UUID,
        current_user: User,
    ) -> List[WorkflowApproval]:
        batch_rows = WorkflowApprovalRepository.get_batch(db, batch_id)
        if not batch_rows:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Approval batch not found")
        first_row = batch_rows[0]
        if first_row.tenant_id != current_user.tenant_id and not current_user.is_platform_admin:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cross-tenant access forbidden")
        return batch_rows

    @staticmethod
    def list_approvals(
        db: Session,
        tenant_id: UUID,
        current_user: User,
        status_filter: str = "PENDING",
        issue_id: Optional[UUID] = None,
    ) -> List[Dict[str, Any]]:
        q = db.query(WorkflowApproval).filter(WorkflowApproval.tenant_id == tenant_id)
        if issue_id is not None:
            q = q.filter(WorkflowApproval.issue_id == issue_id)

        all_rows = q.order_by(WorkflowApproval.created_at.desc(), WorkflowApproval.step_order.asc()).all()
        if not all_rows:
            return []

        active_role = current_user.role if (current_user.role and current_user.role.is_active) else None
        perms = (active_role.permissions or {}) if active_role else {}
        can_view_all = bool(
            is_workspace_admin(current_user)
            or perms.get("approval:read") is True
            or perms.get("approval:manage") is True
            or perms.get("issue:manage") is True
        )

        # Compute per-batch min pending step and max step order across all rows in each batch
        batch_ids = {r.approval_batch_id for r in all_rows}
        batch_all_rows = (
            db.query(WorkflowApproval)
            .filter(WorkflowApproval.approval_batch_id.in_(batch_ids))
            .all()
        )
        min_pending_by_batch: Dict[UUID, Optional[int]] = {}
        max_step_by_batch: Dict[UUID, int] = {}
        for r in batch_all_rows:
            b_id = r.approval_batch_id
            max_step_by_batch[b_id] = max(max_step_by_batch.get(b_id, 1), r.step_order)
            if r.approval_status == "PENDING":
                prev = min_pending_by_batch.get(b_id)
                if prev is None or r.step_order < prev:
                    min_pending_by_batch[b_id] = r.step_order

        # Preload related objects in bulk
        issue_ids = {r.issue_id for r in all_rows if r.issue_id}
        trans_ids = {r.transition_id for r in all_rows if r.transition_id}
        role_ids = {r.approver_role_id for r in all_rows if r.approver_role_id}
        user_ids = {r.submitter_id for r in all_rows if r.submitter_id}
        user_ids.update(r.approver_user_id for r in all_rows if r.approver_user_id)
        user_ids.update(r.decided_by_user_id for r in all_rows if r.decided_by_user_id)

        issue_map = {
            i.id: i
            for i in db.query(Issue).filter(Issue.id.in_(issue_ids)).all()
        } if issue_ids else {}
        trans_map = {
            t.id: t
            for t in db.query(WorkflowTransition).filter(WorkflowTransition.id.in_(trans_ids)).all()
        } if trans_ids else {}
        state_ids = set()
        for t in trans_map.values():
            state_ids.add(t.from_state_id)
            state_ids.add(t.to_state_id)
        state_map = {
            s.id: s
            for s in db.query(WorkflowState).filter(WorkflowState.id.in_(state_ids)).all()
        } if state_ids else {}
        role_map = {
            rl.id: rl
            for rl in db.query(Role).filter(Role.id.in_(role_ids)).all()
        } if role_ids else {}
        user_map = {
            u.id: u
            for u in db.query(User).filter(User.id.in_(user_ids)).all()
        } if user_ids else {}

        def _fmt_user(uid: Optional[UUID]) -> Optional[str]:
            if not uid or uid not in user_map:
                return None
            u = user_map[uid]
            full = f"{u.first_name or ''} {u.last_name or ''}".strip()
            return full or u.email

        norm_filter = (status_filter or "PENDING").upper()
        # Keep batch rows intact when PENDING (show full batch steps for any batch that has PENDING or matches filter)
        matching_batch_ids = set()
        if norm_filter != "ALL":
            for r in all_rows:
                if r.approval_status == norm_filter:
                    matching_batch_ids.add(r.approval_batch_id)

        involved_batch_ids = set()
        if not can_view_all:
            for r in all_rows:
                if (
                    r.submitter_id == current_user.id
                    or r.approver_user_id == current_user.id
                    or (r.approver_role_id and current_user.role_id == r.approver_role_id)
                ):
                    involved_batch_ids.add(r.approval_batch_id)

        items: List[Dict[str, Any]] = []
        for r in all_rows:
            if not can_view_all and r.approval_batch_id not in involved_batch_ids:
                continue

            if norm_filter != "ALL" and r.approval_batch_id not in matching_batch_ids:
                continue

            min_pend = min_pending_by_batch.get(r.approval_batch_id)
            is_current_step = bool(r.approval_status == "PENDING" and min_pend == r.step_order)
            is_direct = bool(r.approver_user_id == current_user.id)
            is_role_holder = bool(
                r.approver_role_id
                and current_user.role_id == r.approver_role_id
                and active_role is not None
            )
            is_not_submitter = (current_user.id != r.submitter_id) or current_user.is_platform_admin
            can_decide = bool(
                is_current_step
                and (is_direct or is_role_holder or current_user.is_platform_admin)
                and is_not_submitter
            )

            iss = issue_map.get(r.issue_id) if r.issue_id else None
            tr = trans_map.get(r.transition_id)
            from_st = state_map.get(tr.from_state_id) if tr else None
            to_st = state_map.get(tr.to_state_id) if tr else None
            role_obj = role_map.get(r.approver_role_id) if r.approver_role_id else None

            items.append(
                {
                    "id": r.id,
                    "tenant_id": r.tenant_id,
                    "approval_batch_id": r.approval_batch_id,
                    "issue_id": r.issue_id,
                    "test_run_id": r.test_run_id,
                    "transition_id": r.transition_id,
                    "step_order": r.step_order,
                    "rule_type": r.rule_type,
                    "approver_role_id": r.approver_role_id,
                    "approver_user_id": r.approver_user_id,
                    "submitter_id": r.submitter_id,
                    "approval_status": r.approval_status,
                    "decided_by_user_id": r.decided_by_user_id,
                    "decision_notes": r.decision_notes,
                    "decision_at": r.decision_at,
                    "created_at": r.created_at,
                    "issue_key": iss.issue_key if iss else None,
                    "issue_title": iss.title if iss else None,
                    "issue_category": iss.issue_category if iss else None,
                    "transition_name": tr.name if tr else None,
                    "from_state_name": from_st.name if from_st else None,
                    "to_state_name": to_st.name if to_st else None,
                    "submitter_name": _fmt_user(r.submitter_id),
                    "approver_role_name": role_obj.role_name if role_obj else None,
                    "approver_user_name": _fmt_user(r.approver_user_id),
                    "decided_by_name": _fmt_user(r.decided_by_user_id),
                    "is_current_step": is_current_step,
                    "can_decide": can_decide,
                    "total_steps": max_step_by_batch.get(r.approval_batch_id, 1),
                }
            )

        return items

