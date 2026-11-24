from typing import Optional, List, Dict, Any
from uuid import UUID, uuid4
from datetime import datetime, timezone
from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from models.user import User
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

        return WorkflowRepository.create_workflow(
            db=db,
            data=data,
            tenant_id=target_tenant_id,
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

        return WorkflowRepository.update_workflow(db, wf, data)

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
                        approval_rules=dict(tr.approval_rules or {}),
                    )
                )
        db.flush()

        initial_count = sum(1 for s in sorted_states if s.is_initial)
        if initial_count == 1:
            cloned_wf.is_active = True

        db.commit()
        return WorkflowService.get_workflow_by_id(db, cloned_wf.id)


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

        return WorkflowStateRepository.create_state(db, workflow_id, data)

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

        return WorkflowStateRepository.update_state(db, state, data)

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

        WorkflowStateRepository.delete_state(db, state)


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

        return WorkflowTransitionRepository.create_transition(db, workflow_id, data)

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

        return WorkflowTransitionRepository.update_transition(db, trans, data)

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

        WorkflowTransitionRepository.delete_transition(db, trans)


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

        batch_id = uuid4()
        rows: List[WorkflowApproval] = []

        for step in data.steps:
            # Enforce separation of duties (prohibit self-approval)
            if step.approver_user_id and step.approver_user_id == current_user.id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Self-approval is prohibited: submitter cannot be an assigned approver"
                )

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

        # Check permission: User must be designated approver or hold approver role
        is_direct_user = row.approver_user_id == current_user.id
        is_role_holder = bool(row.approver_role_id and current_user.role_id == row.approver_role_id)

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
        # Only submitter or platform/tenant admin can cancel
        if not (current_user.is_platform_admin or current_user.id == first_row.submitter_id):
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

