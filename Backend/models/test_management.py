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
    Table,
    Column,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core.database import Base

# Minimal stub so SQLAlchemy metadata can resolve FK to Developer 1's projects table
if "projects" not in Base.metadata.tables:
    Table(
        "projects",
        Base.metadata,
        Column("id", UUID(as_uuid=True), primary_key=True),
        Column("tenant_id", UUID(as_uuid=True), nullable=False),
        Column("name", String(255), nullable=False),
        Column("slug", String(100), nullable=False),
        Column("description", Text, nullable=True),
        Column("settings", JSONB, nullable=True),
        Column("is_active", Boolean, nullable=False, default=True),
        Column("created_by", UUID(as_uuid=True), nullable=True),
        Column("created_at", DateTime(timezone=True), nullable=False),
        Column("updated_at", DateTime(timezone=True), nullable=False),
        extend_existing=True,
    )


class TestSuite(Base):
    """
    Adjacency List tree (parent_suite_id) organizing test cases hierarchically
    within projects and modules.
    """
    __tablename__ = "test_suites"
    __test__ = False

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
    project_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    project_module_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        nullable=True
    )
    parent_suite_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        nullable=True
    )
    name: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )
    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )
    sort_order: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False
    )
    is_deleted: Mapped[bool] = mapped_column(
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

    # Relationships
    tenant = relationship("Tenant", foreign_keys=[tenant_id], overlaps="sub_suites,parent_suite,test_cases")
    parent_suite = relationship("TestSuite", remote_side=[id], back_populates="sub_suites", foreign_keys=[parent_suite_id], overlaps="tenant")
    sub_suites = relationship("TestSuite", back_populates="parent_suite", cascade="all", overlaps="tenant")
    test_cases = relationship("TestCase", back_populates="test_suite", overlaps="tenant")

    __table_args__ = (
        UniqueConstraint("id", "project_id", "tenant_id", name="uq_ts_id_project_tenant"),
        UniqueConstraint("id", "tenant_id", name="uq_ts_id_tenant"),
        ForeignKeyConstraint(
            ["parent_suite_id", "project_id", "tenant_id"],
            ["test_suites.id", "test_suites.project_id", "test_suites.tenant_id"],
            ondelete="NO ACTION",
            name="fk_ts_parent"
        ),
        CheckConstraint("parent_suite_id != id", name="chk_ts_parent_distinct"),
        UniqueConstraint(
            "tenant_id", "project_id", "parent_suite_id", "name",
            name="uq_ts_sibling_name",
            postgresql_nulls_not_distinct=True
        ),
        Index("idx_ts_hierarchy", "tenant_id", "project_id", "parent_suite_id"),
    )


class TestCase(Base):
    """
    Test case specification, preconditions, execution type, estimated duration,
    and workflow state machine bindings.
    """
    __tablename__ = "test_cases"
    __test__ = False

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
    project_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    test_suite_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        nullable=False,
        index=True
    )
    case_key: Mapped[str] = mapped_column(
        String(30),
        nullable=False
    )
    case_number: Mapped[int] = mapped_column(
        Integer,
        nullable=False
    )
    title: Mapped[str] = mapped_column(
        String(255),
        nullable=False
    )
    preconditions: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )
    priority_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("master_data_options.id", ondelete="RESTRICT"),
        nullable=False
    )
    execution_type_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("master_data_options.id", ondelete="RESTRICT"),
        nullable=False
    )
    workflow_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("workflows.id", ondelete="RESTRICT"),
        nullable=False
    )
    current_state_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        nullable=False
    )
    estimated_duration_sec: Mapped[int] = mapped_column(
        Integer,
        default=300,
        nullable=False
    )
    custom_field_values: Mapped[dict] = mapped_column(
        JSONB,
        default=dict,
        nullable=False
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False
    )
    is_deleted: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False
    )
    created_by_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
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

    # Relationships
    tenant = relationship("Tenant", foreign_keys=[tenant_id], overlaps="test_cases,test_suite")
    test_suite = relationship("TestSuite", back_populates="test_cases", foreign_keys=[test_suite_id])
    priority = relationship("MasterDataOption", foreign_keys=[priority_id])
    execution_type = relationship("MasterDataOption", foreign_keys=[execution_type_id])
    workflow = relationship("Workflow", foreign_keys=[workflow_id])
    current_state = relationship("WorkflowState", foreign_keys=[current_state_id])
    created_by_user = relationship("User", foreign_keys=[created_by_user_id])
    steps = relationship("TestStep", back_populates="test_case", cascade="all, delete-orphan", order_by="TestStep.step_number")

    @property
    def created_by_name(self) -> str | None:
        if not self.created_by_user:
            return None
        name = f"{self.created_by_user.first_name or ''} {self.created_by_user.last_name or ''}".strip()
        return name or self.created_by_user.email

    @property
    def created_by_email(self) -> str | None:
        return self.created_by_user.email if self.created_by_user else None

    __table_args__ = (
        UniqueConstraint("id", "project_id", "tenant_id", name="uq_tc_id_project_tenant"),
        UniqueConstraint("id", "tenant_id", name="uq_tc_id_tenant"),
        ForeignKeyConstraint(
            ["test_suite_id", "project_id", "tenant_id"],
            ["test_suites.id", "test_suites.project_id", "test_suites.tenant_id"],
            ondelete="RESTRICT",
            name="fk_tc_suite"
        ),
        ForeignKeyConstraint(
            ["current_state_id", "workflow_id"],
            ["workflow_states.id", "workflow_states.workflow_id"],
            ondelete="RESTRICT",
            name="fk_tc_state_workflow"
        ),
        UniqueConstraint("tenant_id", "project_id", "case_number", name="uq_tc_number"),
        UniqueConstraint("tenant_id", "case_key", name="uq_tc_key"),
        Index("idx_tc_suite", "tenant_id", "test_suite_id", "is_deleted"),
        Index("idx_tc_custom_fields", "custom_field_values", postgresql_using="gin"),
    )


class TestStep(Base):
    """
    Ordered procedural steps belonging to a test case.
    """
    __tablename__ = "test_steps"
    __test__ = False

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
    test_case_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        nullable=False,
        index=True
    )
    step_number: Mapped[int] = mapped_column(
        Integer,
        nullable=False
    )
    action: Mapped[str] = mapped_column(
        Text,
        nullable=False
    )
    expected_result: Mapped[str] = mapped_column(
        Text,
        nullable=False
    )
    test_data: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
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

    # Relationships
    test_case = relationship("TestCase", back_populates="steps", overlaps="tenant")
    tenant = relationship("Tenant", foreign_keys=[tenant_id], overlaps="test_case,steps")

    __table_args__ = (
        ForeignKeyConstraint(
            ["test_case_id", "tenant_id"],
            ["test_cases.id", "test_cases.tenant_id"],
            ondelete="CASCADE",
            name="fk_tstep_case"
        ),
        CheckConstraint("step_number > 0", name="chk_tstep_num_positive"),
        UniqueConstraint("test_case_id", "step_number", name="uq_tstep_order"),
        UniqueConstraint("id", "tenant_id", name="uq_tstep_id_tenant"),
    )
