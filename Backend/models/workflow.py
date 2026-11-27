import uuid
from datetime import datetime
from sqlalchemy import (
    String,
    Boolean,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    CheckConstraint,
    Index,
    Integer,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core.database import Base


class Workflow(Base):
    """
    Finite State Machine container defining lifecycles per entity type:
    'ISSUE', 'BUG', 'TEST_CASE', 'TEST_RUN'.
    Supports 3-tier hierarchy: Global (tenant_id IS NULL), Tenant-wide, or Project Override.
    """
    __tablename__ = "workflows"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("tenants.id", ondelete="CASCADE"),
        nullable=True
    )
    project_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        nullable=True,
        index=True
    )
    name: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )
    entity_type: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
        index=True
    )
    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )
    is_default: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False
    )

    tenant = relationship("Tenant", foreign_keys=[tenant_id])
    states = relationship("WorkflowState", back_populates="workflow", cascade="all, delete-orphan", order_by="WorkflowState.sort_order")
    transitions = relationship("WorkflowTransition", back_populates="workflow", cascade="all, delete-orphan")

    __table_args__ = (
        CheckConstraint(
            "tenant_id IS NOT NULL OR project_id IS NULL",
            name="chk_wf_tenant_project"
        ),
        CheckConstraint(
            "entity_type IN ('ISSUE', 'BUG', 'TEST_CASE', 'TEST_RUN')",
            name="chk_wf_entity_type"
        ),
        UniqueConstraint(
            "name", "tenant_id", "project_id",
            name="uq_wf_name",
            postgresql_nulls_not_distinct=True
        ),
        UniqueConstraint(
            "id", "tenant_id",
            name="uq_wf_id_tenant"
        ),
        UniqueConstraint(
            "id", "entity_type",
            name="uq_wf_id_entity"
        ),
        Index(
            "idx_workflows_entity",
            "entity_type", "is_active", "tenant_id", "project_id"
        ),
    )


class WorkflowState(Base):
    """
    Discrete state nodes belonging to a workflow.
    Anchored to workflow_id to eliminate nullable composite key bypasses.
    """
    __tablename__ = "workflow_states"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4
    )
    workflow_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("workflows.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    name: Mapped[str] = mapped_column(
        String(50),
        nullable=False
    )
    state_category: Mapped[str] = mapped_column(
        String(30),
        nullable=False
    )
    color_hex: Mapped[str] = mapped_column(
        String(7),
        default="#6B7280",
        nullable=False
    )
    is_initial: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False
    )
    is_terminal: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False
    )
    sort_order: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False
    )
    rules: Mapped[dict] = mapped_column(
        JSONB,
        default=dict,
        server_default=text("'{}'::jsonb"),
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    workflow = relationship("Workflow", back_populates="states")

    __table_args__ = (
        CheckConstraint(
            "state_category IN ('OPEN', 'IN_PROGRESS', 'UNDER_REVIEW', 'RESOLVED', 'CLOSED')",
            name="chk_ws_category"
        ),
        UniqueConstraint(
            "id", "workflow_id",
            name="uq_ws_id_workflow"
        ),
        UniqueConstraint(
            "workflow_id", "name",
            name="uq_ws_workflow_name"
        ),
        Index(
            "idx_ws_single_initial",
            "workflow_id",
            unique=True,
            postgresql_where=text("is_initial = TRUE")
        ),
    )


class WorkflowTransition(Base):
    """
    Directed state transitions defining allowed roles, required fields, and approval gates.
    from_state_id and to_state_id are guaranteed to belong to the same workflow.
    """
    __tablename__ = "workflow_transitions"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4
    )
    workflow_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("workflows.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    from_state_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        nullable=False
    )
    to_state_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        nullable=False
    )
    name: Mapped[str] = mapped_column(
        String(50),
        nullable=False
    )
    allowed_roles: Mapped[list] = mapped_column(
        JSONB,
        default=list,
        server_default=text("'[]'::jsonb"),
        nullable=False
    )
    required_fields: Mapped[list] = mapped_column(
        JSONB,
        default=list,
        server_default=text("'[]'::jsonb"),
        nullable=False
    )
    requires_approval: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False
    )
    requires_time_log: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default=text("false"),
        nullable=False
    )
    approval_rules: Mapped[dict] = mapped_column(
        JSONB,
        default=dict,
        server_default=text("'{}'::jsonb"),
        nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    workflow = relationship("Workflow", back_populates="transitions")
    from_state = relationship(
        "WorkflowState",
        foreign_keys=[from_state_id],
        primaryjoin="WorkflowTransition.from_state_id == WorkflowState.id"
    )
    to_state = relationship(
        "WorkflowState",
        foreign_keys=[to_state_id],
        primaryjoin="WorkflowTransition.to_state_id == WorkflowState.id"
    )

    __table_args__ = (
        ForeignKeyConstraint(
            ["from_state_id", "workflow_id"],
            ["workflow_states.id", "workflow_states.workflow_id"],
            ondelete="CASCADE",
            name="fk_wt_from_state"
        ),
        ForeignKeyConstraint(
            ["to_state_id", "workflow_id"],
            ["workflow_states.id", "workflow_states.workflow_id"],
            ondelete="CASCADE",
            name="fk_wt_to_state"
        ),
        CheckConstraint(
            "from_state_id != to_state_id",
            name="chk_wt_distinct_states"
        ),
        UniqueConstraint(
            "workflow_id", "from_state_id", "to_state_id",
            name="uq_wt_edge"
        ),
        UniqueConstraint(
            "id", "workflow_id",
            name="uq_wt_id_workflow"
        ),
    )


class WorkflowApproval(Base):
    """
    Multi-step, ordered approval tracking for issues and test runs.
    Enforces separation of duties, quorum evaluation, and batch audit tracking.
    """
    __tablename__ = "workflow_approvals"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("tenants.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    approval_batch_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        nullable=False,
        index=True
    )
    issue_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        nullable=True,
        index=True
    )
    test_run_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        nullable=True,
        index=True
    )
    transition_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("workflow_transitions.id", ondelete="RESTRICT"),
        nullable=False
    )
    step_order: Mapped[int] = mapped_column(
        Integer,
        default=1,
        nullable=False
    )
    rule_type: Mapped[str] = mapped_column(
        String(20),
        default="ANY",
        nullable=False
    )
    approver_role_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("roles.id", ondelete="RESTRICT"),
        nullable=True
    )
    approver_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=True
    )
    submitter_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False
    )
    approval_status: Mapped[str] = mapped_column(
        String(20),
        default="PENDING",
        nullable=False
    )
    decided_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=True
    )
    decision_notes: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )
    decision_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    tenant = relationship("Tenant", foreign_keys=[tenant_id])
    transition = relationship("WorkflowTransition", foreign_keys=[transition_id])
    approver_role = relationship("Role", foreign_keys=[approver_role_id])
    approver_user = relationship("User", foreign_keys=[approver_user_id])
    submitter = relationship("User", foreign_keys=[submitter_id])
    decided_by_user = relationship("User", foreign_keys=[decided_by_user_id])

    __table_args__ = (
        CheckConstraint(
            "num_nonnulls(issue_id, test_run_id) = 1",
            name="chk_wa_exclusive_target"
        ),
        CheckConstraint(
            "num_nonnulls(approver_role_id, approver_user_id) = 1",
            name="chk_wa_approver_target"
        ),
        CheckConstraint(
            "approver_user_id IS NULL OR approver_user_id != submitter_id",
            name="chk_wa_no_self_approval"
        ),
        CheckConstraint(
            "approval_status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'SUPERSEDED')",
            name="chk_wa_status_domain"
        ),
        CheckConstraint(
            """
            (approval_status IN ('APPROVED', 'REJECTED') AND decided_by_user_id IS NOT NULL AND decision_at IS NOT NULL) OR
            (approval_status IN ('PENDING', 'CANCELLED', 'SUPERSEDED') AND decided_by_user_id IS NULL AND decision_at IS NULL)
            """,
            name="chk_wa_decision_audit"
        ),
        UniqueConstraint(
            "approval_batch_id", "step_order", "approver_role_id", "approver_user_id",
            name="uq_wa_batch_step_assignment",
            postgresql_nulls_not_distinct=True
        ),
        Index("idx_wa_batch_lookup", "tenant_id", "approval_batch_id", "step_order", "approval_status"),
        Index("idx_wa_entity_lookup", "tenant_id", "issue_id", "test_run_id", "approval_status"),
    )
