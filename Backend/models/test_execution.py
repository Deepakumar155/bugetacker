"""
Phase 6: Test Execution & Run Management Models
Tables: test_runs, test_run_cases, test_execution_results
"""
import uuid
from datetime import datetime, date
from typing import Optional

from sqlalchemy import (
    Boolean, CheckConstraint, Date, DateTime, ForeignKey, ForeignKeyConstraint,
    Index, Integer, String, Text, UniqueConstraint, func, text
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core.database import Base
from models.project import Sprint, Milestone, ProjectModule


class TestRun(Base):
    """
    A test execution campaign within a project.
    Tracks lifecycle through a TEST_RUN workflow.
    test_runs has composite unique (id, project_id, tenant_id) and (id, tenant_id)
    so test_execution_results and workflow_approvals can reference it safely.
    """
    __tablename__ = "test_runs"
    __test__ = False

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("tenants.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    project_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        nullable=False,
        index=True,
    )
    # Optional Developer 1 references — deferred FKs
    sprint_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), nullable=True
    )
    milestone_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), nullable=True
    )
    project_module_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("project_modules.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    run_key: Mapped[str] = mapped_column(String(30), nullable=False)
    run_number: Mapped[int] = mapped_column(Integer, nullable=False)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    environment: Mapped[str] = mapped_column(
        String(50), nullable=False, default="Staging",
        server_default=text("'Staging'")
    )
    workflow_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("workflows.id", ondelete="RESTRICT"),
        nullable=False,
    )
    current_state_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), nullable=False
    )
    assigned_to_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    planned_start_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    planned_end_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    actual_start_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    actual_end_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    is_deleted: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    created_by_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(),
        onupdate=func.now(), nullable=False
    )

    # Relationships
    tenant = relationship("Tenant", foreign_keys=[tenant_id])
    workflow = relationship("Workflow", foreign_keys=[workflow_id])
    current_state = relationship(
        "WorkflowState",
        primaryjoin="TestRun.current_state_id == WorkflowState.id",
        foreign_keys="[TestRun.current_state_id]",
    )
    sprint = relationship(
        "Sprint",
        primaryjoin="TestRun.sprint_id == Sprint.id",
        foreign_keys="[TestRun.sprint_id]",
    )
    milestone = relationship(
        "Milestone",
        primaryjoin="TestRun.milestone_id == Milestone.id",
        foreign_keys="[TestRun.milestone_id]",
    )
    project_module = relationship(
        "ProjectModule",
        primaryjoin="TestRun.project_module_id == ProjectModule.id",
        foreign_keys="[TestRun.project_module_id]",
    )
    assigned_to_user = relationship("User", foreign_keys=[assigned_to_user_id])
    created_by_user = relationship("User", foreign_keys=[created_by_user_id])
    run_cases = relationship(
        "TestRunCase",
        back_populates="test_run",
        cascade="all, delete-orphan",
        order_by="TestRunCase.sort_order",
        overlaps="tenant",
    )
    execution_results = relationship(
        "TestExecutionResult", back_populates="test_run", cascade="all, delete-orphan"
    )

    @property
    def sprint_name(self) -> Optional[str]:
        return self.sprint.sprint_name if self.sprint else None

    @property
    def milestone_name(self) -> Optional[str]:
        return self.milestone.milestone_name if self.milestone else None

    @property
    def module_name(self) -> Optional[str]:
        return self.project_module.module_name if self.project_module else None

    @property
    def selected_case_count(self) -> int:
        return len(self.run_cases) if self.run_cases else 0

    @property
    def created_by_name(self) -> Optional[str]:
        if not self.created_by_user:
            return None
        name = f"{self.created_by_user.first_name or ''} {self.created_by_user.last_name or ''}".strip()
        return name or self.created_by_user.email

    @property
    def assigned_to_name(self) -> Optional[str]:
        if not self.assigned_to_user:
            return None
        name = f"{self.assigned_to_user.first_name or ''} {self.assigned_to_user.last_name or ''}".strip()
        return name or self.assigned_to_user.email

    @property
    def workflow_name(self) -> Optional[str]:
        return self.workflow.name if self.workflow else None

    @property
    def status(self) -> Optional[str]:
        return self.current_state.name if self.current_state else None

    @property
    def status_color(self) -> Optional[str]:
        return self.current_state.color_hex if self.current_state else None

    __table_args__ = (
        # Composite unique for FK referencing from test_execution_results
        UniqueConstraint("id", "project_id", "tenant_id", name="uq_tr_id_project_tenant"),
        UniqueConstraint("id", "tenant_id", name="uq_tr_id_tenant"),
        # Composite FK to enforce current_state_id belongs to workflow_id
        ForeignKeyConstraint(
            ["current_state_id", "workflow_id"],
            ["workflow_states.id", "workflow_states.workflow_id"],
            ondelete="RESTRICT",
            name="fk_tr_state_workflow",
        ),
        UniqueConstraint("tenant_id", "project_id", "run_number", name="uq_tr_number"),
        UniqueConstraint("tenant_id", "run_key", name="uq_tr_key"),
        Index("idx_tr_status", "tenant_id", "project_id", "current_state_id"),
        Index("idx_tr_project", "tenant_id", "project_id", "is_deleted"),
    )


class TestExecutionResult(Base):
    """
    Individual test case execution result within a test run.
    Preserves full execution history (multiple attempts allowed).
    Soft-reference to defect issues via column-list SET NULL.
    """
    __tablename__ = "test_execution_results"
    __test__ = False

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("tenants.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    project_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        nullable=False,
        index=True,
    )
    test_run_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), nullable=False, index=True
    )
    test_case_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), nullable=False, index=True
    )
    attempt_number: Mapped[int] = mapped_column(
        Integer, nullable=False, default=1, server_default=text("1")
    )
    execution_status_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("master_data_options.id", ondelete="RESTRICT"),
        nullable=False,
    )
    executed_by_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    executed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    actual_duration_sec: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    # Defect linking — column-list SET NULL: only defect_issue_id is nulled on issue delete
    defect_issue_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), nullable=True, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(),
        onupdate=func.now(), nullable=False
    )

    # Relationships
    tenant = relationship("Tenant", foreign_keys=[tenant_id], overlaps="execution_results,test_run")
    test_run = relationship("TestRun", back_populates="execution_results", overlaps="tenant")
    test_case = relationship(
        "TestCase",
        primaryjoin="TestExecutionResult.test_case_id == TestCase.id",
        foreign_keys="[TestExecutionResult.test_case_id]",
    )
    execution_status = relationship(
        "MasterDataOption",
        primaryjoin="TestExecutionResult.execution_status_id == MasterDataOption.id",
        foreign_keys="[TestExecutionResult.execution_status_id]",
    )
    executed_by_user = relationship("User", foreign_keys=[executed_by_user_id])

    @property
    def executed_by_name(self) -> Optional[str]:
        if not self.executed_by_user:
            return None
        name = f"{self.executed_by_user.first_name or ''} {self.executed_by_user.last_name or ''}".strip()
        return name or self.executed_by_user.email

    @property
    def executed_by_email(self) -> Optional[str]:
        return self.executed_by_user.email if self.executed_by_user else None

    @property
    def status(self) -> Optional[str]:
        return self.execution_status.code if self.execution_status else None

    @property
    def status_label(self) -> Optional[str]:
        return self.execution_status.display_name if self.execution_status else None

    @property
    def test_case_title(self) -> Optional[str]:
        return self.test_case.title if self.test_case else None

    @property
    def test_case_key(self) -> Optional[str]:
        return self.test_case.case_key if self.test_case else None

    __table_args__ = (
        UniqueConstraint("id", "tenant_id", name="uq_ter_id_tenant"),
        # Composite FK: test_run must be in same project + tenant
        ForeignKeyConstraint(
            ["test_run_id", "project_id", "tenant_id"],
            ["test_runs.id", "test_runs.project_id", "test_runs.tenant_id"],
            ondelete="RESTRICT",
            name="fk_ter_run",
        ),
        # Composite FK: test_case must be in same project + tenant
        ForeignKeyConstraint(
            ["test_case_id", "project_id", "tenant_id"],
            ["test_cases.id", "test_cases.project_id", "test_cases.tenant_id"],
            ondelete="RESTRICT",
            name="fk_ter_case",
        ),
        # Column-list SET NULL: only defect_issue_id is nulled when issue is deleted
        # PostgreSQL 15+ syntax — handled via raw DDL in migration
        CheckConstraint("attempt_number > 0", name="chk_ter_attempt_positive"),
        UniqueConstraint(
            "test_run_id", "test_case_id", "attempt_number",
            name="uq_ter_attempt"
        ),
        Index("idx_ter_lookup", "tenant_id", "test_run_id", "execution_status_id"),
        Index("idx_ter_defect", "defect_issue_id", "project_id", "tenant_id"),
        Index("idx_ter_case", "tenant_id", "test_case_id"),
    )


class TestRunCase(Base):
    """
    Snapshot link table capturing the exact test cases scoped to a TestRun.
    """
    __tablename__ = "test_run_cases"
    __test__ = False

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("tenants.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    project_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        nullable=False,
        index=True,
    )
    test_run_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        nullable=False,
        index=True,
    )
    test_case_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        nullable=False,
        index=True,
    )
    sort_order: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default=text("0")
    )
    added_by_user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    test_run = relationship(
        "TestRun",
        back_populates="run_cases",
        foreign_keys="[TestRunCase.test_run_id, TestRunCase.project_id, TestRunCase.tenant_id]",
        overlaps="tenant,execution_results",
    )
    test_case = relationship(
        "TestCase",
        primaryjoin="TestRunCase.test_case_id == TestCase.id",
        foreign_keys="[TestRunCase.test_case_id]",
    )

    @property
    def case_key(self) -> Optional[str]:
        return self.test_case.case_key if self.test_case else None

    @property
    def title(self) -> Optional[str]:
        return self.test_case.title if self.test_case else None

    @property
    def priority_name(self) -> Optional[str]:
        return self.test_case.priority_name if self.test_case else None

    @property
    def execution_type_name(self) -> Optional[str]:
        return self.test_case.execution_type_name if self.test_case else None

    @property
    def sprint_id(self) -> Optional[uuid.UUID]:
        return self.test_case.sprint_id if self.test_case else None

    @property
    def sprint_name(self) -> Optional[str]:
        return self.test_case.sprint_name if self.test_case else None

    @property
    def milestone_id(self) -> Optional[uuid.UUID]:
        return self.test_case.milestone_id if self.test_case else None

    @property
    def milestone_name(self) -> Optional[str]:
        return self.test_case.milestone_name if self.test_case else None

    @property
    def project_module_id(self) -> Optional[uuid.UUID]:
        return self.test_case.project_module_id if self.test_case else None

    @property
    def module_name(self) -> Optional[str]:
        return self.test_case.module_name if self.test_case else None

    __table_args__ = (
        ForeignKeyConstraint(
            ["test_run_id", "project_id", "tenant_id"],
            ["test_runs.id", "test_runs.project_id", "test_runs.tenant_id"],
            ondelete="CASCADE",
            name="fk_trc_run",
        ),
        ForeignKeyConstraint(
            ["test_case_id", "project_id", "tenant_id"],
            ["test_cases.id", "test_cases.project_id", "test_cases.tenant_id"],
            ondelete="CASCADE",
            name="fk_trc_case",
        ),
        UniqueConstraint("test_run_id", "test_case_id", name="uq_trc_run_case"),
        Index("idx_trc_run_tenant", "tenant_id", "test_run_id"),
    )
