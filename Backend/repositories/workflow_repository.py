from typing import Optional, List, Dict
from uuid import UUID
from datetime import datetime, timezone
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import or_, and_

from models.workflow import (
    Workflow,
    WorkflowState,
    WorkflowTransition,
    WorkflowApproval,
)
from schemas.workflow import (
    WorkflowCreate,
    WorkflowUpdate,
    WorkflowStateCreate,
    WorkflowStateUpdate,
    WorkflowTransitionCreate,
    WorkflowTransitionUpdate,
)


class WorkflowRepository:
    @staticmethod
    def get_by_id(db: Session, workflow_id: UUID) -> Optional[Workflow]:
        return (
            db.query(Workflow)
            .options(
                joinedload(Workflow.states),
                joinedload(Workflow.transitions).joinedload(WorkflowTransition.from_state),
                joinedload(Workflow.transitions).joinedload(WorkflowTransition.to_state),
            )
            .filter(Workflow.id == workflow_id)
            .first()
        )

    @staticmethod
    def resolve_workflow(
        db: Session,
        entity_type: str,
        tenant_id: Optional[UUID] = None,
        project_id: Optional[UUID] = None,
    ) -> Optional[Workflow]:
        """
        Resolves the active workflow applying the 3-tier hierarchy:
        Tier 3 (Project Override) > Tier 2 (Tenant Config) > Tier 1 (Global Default).
        Prefers is_default=True at the winning tier.
        """
        # Tier 3: Project-specific workflow (must be active & marked default for project)
        if tenant_id and project_id:
            proj_wf = (
                db.query(Workflow)
                .options(joinedload(Workflow.states), joinedload(Workflow.transitions))
                .filter(
                    Workflow.entity_type == entity_type,
                    Workflow.tenant_id == tenant_id,
                    Workflow.project_id == project_id,
                    Workflow.is_active.is_(True),
                    Workflow.is_default.is_(True),
                )
                .order_by(Workflow.created_at.desc())
                .first()
            )
            if proj_wf:
                return proj_wf

        # Tier 2: Tenant-level workflow (must be active & marked default for tenant)
        if tenant_id:
            tenant_wf = (
                db.query(Workflow)
                .options(joinedload(Workflow.states), joinedload(Workflow.transitions))
                .filter(
                    Workflow.entity_type == entity_type,
                    Workflow.tenant_id == tenant_id,
                    Workflow.project_id.is_(None),
                    Workflow.is_active.is_(True),
                    Workflow.is_default.is_(True),
                )
                .order_by(Workflow.created_at.desc())
                .first()
            )
            if tenant_wf:
                return tenant_wf

        # Tier 1: Global default workflow
        global_wf = (
            db.query(Workflow)
            .options(joinedload(Workflow.states), joinedload(Workflow.transitions))
            .filter(
                Workflow.entity_type == entity_type,
                Workflow.tenant_id.is_(None),
                Workflow.project_id.is_(None),
                Workflow.is_active.is_(True),
            )
            .order_by(Workflow.is_default.desc(), Workflow.created_at.desc())
            .first()
        )
        return global_wf

    @staticmethod
    def list_workflows(
        db: Session,
        entity_type: Optional[str] = None,
        tenant_id: Optional[UUID] = None,
        project_id: Optional[UUID] = None,
        include_global: bool = True,
    ) -> List[Workflow]:
        query = db.query(Workflow).options(joinedload(Workflow.states))

        if entity_type:
            query = query.filter(Workflow.entity_type == entity_type)

        scope_filters = []
        if include_global:
            scope_filters.append(
                and_(Workflow.tenant_id.is_(None), Workflow.project_id.is_(None))
            )
        if tenant_id:
            if project_id:
                scope_filters.append(
                    and_(Workflow.tenant_id == tenant_id, Workflow.project_id == project_id)
                )
            else:
                scope_filters.append(Workflow.tenant_id == tenant_id)

        if scope_filters:
            query = query.filter(or_(*scope_filters))

        return query.order_by(Workflow.entity_type, Workflow.name).all()

    @staticmethod
    def create_workflow(
        db: Session,
        data: WorkflowCreate,
        tenant_id: Optional[UUID] = None,
    ) -> Workflow:
        wf = Workflow(
            tenant_id=tenant_id,
            project_id=data.project_id,
            name=data.name,
            entity_type=data.entity_type.value,
            description=data.description,
            is_default=data.is_default,
            is_active=False,  # Defaults inactive until initial state exists
        )
        db.add(wf)
        db.commit()
        db.refresh(wf)
        return wf

    @staticmethod
    def update_workflow(
        db: Session,
        workflow: Workflow,
        data: WorkflowUpdate,
    ) -> Workflow:
        if data.name is not None:
            workflow.name = data.name
        if data.description is not None:
            workflow.description = data.description
        if data.is_default is not None:
            workflow.is_default = data.is_default
        if data.is_active is not None:
            workflow.is_active = data.is_active

        db.commit()
        db.refresh(workflow)
        return workflow

    @staticmethod
    def delete_workflow(db: Session, workflow: Workflow) -> None:
        if workflow.is_active:
            workflow.is_active = False
            db.flush()
        db.delete(workflow)
        db.commit()


class WorkflowStateRepository:
    @staticmethod
    def get_by_id(db: Session, state_id: UUID) -> Optional[WorkflowState]:
        return db.query(WorkflowState).filter(WorkflowState.id == state_id).first()

    @staticmethod
    def get_initial_state(db: Session, workflow_id: UUID) -> Optional[WorkflowState]:
        return (
            db.query(WorkflowState)
            .filter(WorkflowState.workflow_id == workflow_id, WorkflowState.is_initial.is_(True))
            .first()
        )

    @staticmethod
    def create_state(
        db: Session,
        workflow_id: UUID,
        data: WorkflowStateCreate,
    ) -> WorkflowState:
        state = WorkflowState(
            workflow_id=workflow_id,
            name=data.name,
            state_category=data.state_category.value,
            color_hex=data.color_hex,
            is_initial=data.is_initial,
            is_terminal=data.is_terminal,
            sort_order=data.sort_order,
            rules=dict(data.rules or {}),
        )
        db.add(state)
        db.commit()
        db.refresh(state)
        return state

    @staticmethod
    def update_state(
        db: Session,
        state: WorkflowState,
        data: WorkflowStateUpdate,
    ) -> WorkflowState:
        if data.name is not None:
            state.name = data.name
        if data.state_category is not None:
            state.state_category = data.state_category.value
        if data.color_hex is not None:
            state.color_hex = data.color_hex
        if data.is_initial is not None:
            state.is_initial = data.is_initial
        if data.is_terminal is not None:
            state.is_terminal = data.is_terminal
        if data.sort_order is not None:
            state.sort_order = data.sort_order
        if data.rules is not None:
            state.rules = dict(data.rules)

        db.commit()
        db.refresh(state)
        return state

    @staticmethod
    def delete_state(db: Session, state: WorkflowState) -> None:
        db.delete(state)
        db.commit()


class WorkflowTransitionRepository:
    @staticmethod
    def get_by_id(db: Session, transition_id: UUID) -> Optional[WorkflowTransition]:
        return (
            db.query(WorkflowTransition)
            .options(
                joinedload(WorkflowTransition.from_state),
                joinedload(WorkflowTransition.to_state),
                joinedload(WorkflowTransition.workflow),
            )
            .filter(WorkflowTransition.id == transition_id)
            .first()
        )

    @staticmethod
    def get_valid_transitions(
        db: Session,
        workflow_id: UUID,
        from_state_id: UUID,
    ) -> List[WorkflowTransition]:
        return (
            db.query(WorkflowTransition)
            .options(joinedload(WorkflowTransition.to_state))
            .filter(
                WorkflowTransition.workflow_id == workflow_id,
                WorkflowTransition.from_state_id == from_state_id,
            )
            .all()
        )

    @staticmethod
    def create_transition(
        db: Session,
        workflow_id: UUID,
        data: WorkflowTransitionCreate,
    ) -> WorkflowTransition:
        trans = WorkflowTransition(
            workflow_id=workflow_id,
            from_state_id=data.from_state_id,
            to_state_id=data.to_state_id,
            name=data.name,
            allowed_roles=data.allowed_roles or [],
            required_fields=data.required_fields or [],
            requires_approval=data.requires_approval,
            requires_time_log=data.requires_time_log,
            approval_rules=data.approval_rules or {},
        )
        db.add(trans)
        db.commit()
        db.refresh(trans)
        return trans

    @staticmethod
    def update_transition(
        db: Session,
        transition: WorkflowTransition,
        data: WorkflowTransitionUpdate,
    ) -> WorkflowTransition:
        if data.name is not None:
            transition.name = data.name
        if data.from_state_id is not None:
            transition.from_state_id = data.from_state_id
        if data.to_state_id is not None:
            transition.to_state_id = data.to_state_id
        if data.allowed_roles is not None:
            transition.allowed_roles = data.allowed_roles
        if data.required_fields is not None:
            transition.required_fields = data.required_fields
        if data.requires_approval is not None:
            transition.requires_approval = data.requires_approval
        if data.requires_time_log is not None:
            transition.requires_time_log = data.requires_time_log
        if data.approval_rules is not None:
            transition.approval_rules = data.approval_rules

        db.commit()
        db.refresh(transition)
        return transition

    @staticmethod
    def delete_transition(db: Session, transition: WorkflowTransition) -> None:
        db.delete(transition)
        db.commit()


class WorkflowApprovalRepository:
    @staticmethod
    def get_by_id(db: Session, approval_id: UUID) -> Optional[WorkflowApproval]:
        return (
            db.query(WorkflowApproval)
            .options(
                joinedload(WorkflowApproval.transition),
                joinedload(WorkflowApproval.approver_user),
                joinedload(WorkflowApproval.approver_role),
            )
            .filter(WorkflowApproval.id == approval_id)
            .first()
        )

    @staticmethod
    def get_batch(db: Session, batch_id: UUID) -> List[WorkflowApproval]:
        return (
            db.query(WorkflowApproval)
            .filter(WorkflowApproval.approval_batch_id == batch_id)
            .order_by(WorkflowApproval.step_order.asc())
            .all()
        )

    @staticmethod
    def get_active_batch_for_entity(
        db: Session,
        issue_id: Optional[UUID] = None,
        test_run_id: Optional[UUID] = None,
    ) -> List[WorkflowApproval]:
        query = db.query(WorkflowApproval)
        if issue_id:
            query = query.filter(WorkflowApproval.issue_id == issue_id)
        elif test_run_id:
            query = query.filter(WorkflowApproval.test_run_id == test_run_id)

        # Active batches contain pending decisions
        latest = (
            query.filter(WorkflowApproval.approval_status == "PENDING")
            .order_by(WorkflowApproval.created_at.desc())
            .first()
        )
        if not latest:
            return []

        return (
            db.query(WorkflowApproval)
            .filter(WorkflowApproval.approval_batch_id == latest.approval_batch_id)
            .order_by(WorkflowApproval.step_order.asc())
            .all()
        )

    @staticmethod
    def create_batch(
        db: Session,
        rows: List[WorkflowApproval],
    ) -> List[WorkflowApproval]:
        for r in rows:
            db.add(r)
        db.commit()
        for r in rows:
            db.refresh(r)
        return rows

    @staticmethod
    def record_decision(
        db: Session,
        approval_row: WorkflowApproval,
        status_value: str,
        user_id: UUID,
        notes: Optional[str] = None,
    ) -> WorkflowApproval:
        approval_row.approval_status = status_value
        approval_row.decided_by_user_id = user_id
        approval_row.decision_notes = notes
        approval_row.decision_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(approval_row)
        return approval_row

    @staticmethod
    def mark_step_peers_superseded(
        db: Session,
        batch_id: UUID,
        step_order: int,
        exclude_id: UUID,
    ) -> None:
        """For ANY quorum: marks remaining pending approvers in that step as SUPERSEDED."""
        db.query(WorkflowApproval).filter(
            WorkflowApproval.approval_batch_id == batch_id,
            WorkflowApproval.step_order == step_order,
            WorkflowApproval.id != exclude_id,
            WorkflowApproval.approval_status == "PENDING",
        ).update(
            {"approval_status": "SUPERSEDED"},
            synchronize_session="fetch",
        )
        db.commit()

    @staticmethod
    def mark_batch_cancelled(
        db: Session,
        batch_id: UUID,
    ) -> None:
        """Upon rejection or cancellation, marks all remaining pending rows in the batch as CANCELLED."""
        db.query(WorkflowApproval).filter(
            WorkflowApproval.approval_batch_id == batch_id,
            WorkflowApproval.approval_status == "PENDING",
        ).update(
            {"approval_status": "CANCELLED"},
            synchronize_session="fetch",
        )
        db.commit()
