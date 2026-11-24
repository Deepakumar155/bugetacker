import uuid
from decimal import Decimal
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
    Numeric,
    Text,
    Table,
    Column,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core.database import Base
from models.project import Sprint, Milestone, ProjectModule

# ---------------------------------------------------------------------------
# Minimal stub so SQLAlchemy metadata can resolve FK to Developer 1's
# `projects` table (which is not managed by Developer 2's ORM models).
# The table is owned by Developer 1; this stub is read-only metadata only.
# ---------------------------------------------------------------------------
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


class Issue(Base):
    """
    Primary work item and defect entity.
    Scoped by tenant_id and project_id.
    Defect fields (steps_to_reproduce, severity, environment, regression_flag) are embedded directly.
    """
    __tablename__ = "issues"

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
    issue_category: Mapped[str] = mapped_column(
        String(20),
        default="ISSUE",
        nullable=False
    )
    issue_key: Mapped[str] = mapped_column(
        String(30),
        nullable=False
    )
    issue_number: Mapped[int] = mapped_column(
        Integer,
        nullable=False
    )
    title: Mapped[str] = mapped_column(
        String(255),
        nullable=False
    )
    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )
    issue_type_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("master_data_options.id", ondelete="RESTRICT"),
        nullable=False
    )
    priority_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("master_data_options.id", ondelete="RESTRICT"),
        nullable=False
    )
    severity_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("master_data_options.id", ondelete="RESTRICT"),
        nullable=True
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
    reporter_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False
    )
    assignee_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True
    )
    sprint_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        nullable=True
    )
    milestone_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        nullable=True
    )
    project_module_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        nullable=True
    )
    parent_issue_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        nullable=True
    )
    estimated_hours: Mapped[Decimal | None] = mapped_column(
        Numeric(6, 2),
        nullable=True
    )
    actual_hours: Mapped[Decimal | None] = mapped_column(
        Numeric(6, 2),
        nullable=True
    )
    custom_field_values: Mapped[dict] = mapped_column(
        JSONB,
        default=dict,
        server_default=text("'{}'::jsonb"),
        nullable=False
    )
    steps_to_reproduce: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )
    expected_behavior: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )
    actual_behavior: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )
    environment: Mapped[str | None] = mapped_column(
        String(100),
        nullable=True
    )
    regression_flag: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False
    )
    is_deleted: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False
    )
    closed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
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
    tenant = relationship("Tenant", foreign_keys=[tenant_id])
    issue_type = relationship("MasterDataOption", foreign_keys=[issue_type_id])
    priority = relationship("MasterDataOption", foreign_keys=[priority_id])
    severity = relationship("MasterDataOption", foreign_keys=[severity_id])
    workflow = relationship("Workflow", foreign_keys=[workflow_id])
    current_state = relationship(
        "WorkflowState",
        foreign_keys=[current_state_id],
        primaryjoin="Issue.current_state_id == WorkflowState.id"
    )
    reporter = relationship("User", foreign_keys=[reporter_id])
    assignee = relationship("User", foreign_keys=[assignee_id])
    parent_issue = relationship(
        "Issue",
        remote_side=[id],
        foreign_keys=[parent_issue_id],
        backref="sub_issues"
    )
    comments = relationship(
        "IssueComment",
        back_populates="issue",
        cascade="all, delete-orphan",
        order_by="IssueComment.created_at.asc()"
    )
    sprint = relationship("Sprint", foreign_keys=[sprint_id], primaryjoin="Issue.sprint_id == Sprint.id")
    milestone = relationship("Milestone", foreign_keys=[milestone_id], primaryjoin="Issue.milestone_id == Milestone.id")
    project_module = relationship("ProjectModule", foreign_keys=[project_module_id], primaryjoin="Issue.project_module_id == ProjectModule.id")
    assignees_list = relationship("IssueAssignee", back_populates="issue", cascade="all, delete-orphan")
    teams_list = relationship("IssueTeam", back_populates="issue", cascade="all, delete-orphan")

    @property
    def status_name(self) -> str | None:
        return self.current_state.name if self.current_state else None

    @property
    def status_color(self) -> str | None:
        return self.current_state.color_hex if self.current_state else None

    @property
    def status_category(self) -> str | None:
        return self.current_state.state_category if self.current_state else None

    @property
    def priority_name(self) -> str | None:
        return self.priority.display_name if self.priority else None

    @property
    def priority_color(self) -> str | None:
        return self.priority.color_hex if self.priority else None

    @property
    def issue_type_name(self) -> str | None:
        return self.issue_type.display_name if self.issue_type else None

    @property
    def severity_name(self) -> str | None:
        return self.severity.display_name if self.severity else None

    @property
    def severity_color(self) -> str | None:
        return self.severity.color_hex if self.severity else None

    @property
    def assignee_name(self) -> str | None:
        if not self.assignee:
            return None
        name = f"{self.assignee.first_name or ''} {self.assignee.last_name or ''}".strip()
        return name or self.assignee.email

    @property
    def reporter_name(self) -> str | None:
        if not self.reporter:
            return None
        name = f"{self.reporter.first_name or ''} {self.reporter.last_name or ''}".strip()
        return name or self.reporter.email

    @property
    def sprint_name(self) -> str | None:
        return self.sprint.sprint_name if self.sprint else None

    @property
    def milestone_name(self) -> str | None:
        return self.milestone.milestone_name if self.milestone else None

    @property
    def module_name(self) -> str | None:
        return self.project_module.module_name if self.project_module else None

    @property
    def assignees(self) -> list:
        res = []
        for a in (self.assignees_list or []):
            if a.user:
                name = f"{a.user.first_name or ''} {a.user.last_name or ''}".strip() or a.user.email
                res.append({"id": a.user.id, "name": name, "email": a.user.email})
        return res

    @property
    def teams(self) -> list:
        res = []
        for t in (self.teams_list or []):
            if t.team:
                res.append({"id": t.team.id, "name": t.team.name})
        return res
    history = relationship(
        "IssueHistory",
        back_populates="issue",
        cascade="all, delete-orphan",
        order_by="IssueHistory.created_at.desc()"
    )

    __table_args__ = (
        CheckConstraint(
            "issue_category IN ('ISSUE', 'BUG')",
            name="chk_issues_category"
        ),
        CheckConstraint(
            """
            (issue_category = 'BUG' AND severity_id IS NOT NULL AND steps_to_reproduce IS NOT NULL) OR
            (issue_category = 'ISSUE')
            """,
            name="chk_issues_bug_fields"
        ),
        UniqueConstraint(
            "id", "project_id", "tenant_id",
            name="uq_issues_id_project_tenant"
        ),
        UniqueConstraint(
            "id", "tenant_id",
            name="uq_issues_id_tenant"
        ),
        ForeignKeyConstraint(
            ["parent_issue_id", "project_id", "tenant_id"],
            ["issues.id", "issues.project_id", "issues.tenant_id"],
            ondelete="NO ACTION",
            name="fk_issues_parent"
        ),
        CheckConstraint(
            "parent_issue_id != id",
            name="chk_issues_parent_distinct"
        ),
        ForeignKeyConstraint(
            ["current_state_id", "workflow_id"],
            ["workflow_states.id", "workflow_states.workflow_id"],
            ondelete="RESTRICT",
            name="fk_issues_state_workflow"
        ),
        UniqueConstraint(
            "tenant_id", "project_id", "issue_number",
            name="uq_issues_number"
        ),
        UniqueConstraint(
            "tenant_id", "issue_key",
            name="uq_issues_key"
        ),
        Index("idx_issues_proj_state", "tenant_id", "project_id", "current_state_id", "is_deleted"),
        Index("idx_issues_parent", "tenant_id", "project_id", "parent_issue_id"),
    )


class IssueComment(Base):
    """
    Relational threaded discussions supporting Markdown formatting, edit history, and soft deletion.
    """
    __tablename__ = "issue_comments"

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
    issue_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False
    )
    comment_body: Mapped[str] = mapped_column(
        Text,
        nullable=False
    )
    is_internal: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False
    )
    is_edited: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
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
    tenant = relationship("Tenant", foreign_keys=[tenant_id], overlaps="comments,issue")
    issue = relationship("Issue", back_populates="comments", overlaps="tenant")
    user = relationship("User", foreign_keys=[user_id])

    @property
    def author_name(self) -> str | None:
        if not self.user:
            return None
        name = f"{self.user.first_name or ''} {self.user.last_name or ''}".strip()
        return name or self.user.email

    @property
    def content(self) -> str:
        return self.comment_body

    __table_args__ = (
        ForeignKeyConstraint(
            ["issue_id", "tenant_id"],
            ["issues.id", "issues.tenant_id"],
            ondelete="CASCADE",
            name="fk_ic_issue"
        ),
        UniqueConstraint("id", "tenant_id", name="uq_ic_id_tenant"),
        Index("idx_comments_issue", "tenant_id", "issue_id", "created_at"),
    )


class IssueHistory(Base):
    """
    User-facing functional changelog tracking fine-grained field diffs for issue timelines.
    """
    __tablename__ = "issue_history"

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
    issue_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        nullable=False
    )
    changed_by_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False
    )
    field_name: Mapped[str] = mapped_column(
        String(50),
        nullable=False
    )
    old_value: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )
    new_value: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    # Relationships
    tenant = relationship("Tenant", foreign_keys=[tenant_id], overlaps="history,issue")
    issue = relationship("Issue", back_populates="history", overlaps="tenant")
    changed_by_user = relationship("User", foreign_keys=[changed_by_user_id])

    @property
    def changed_by_name(self) -> str | None:
        if not self.changed_by_user:
            return None
        name = f"{self.changed_by_user.first_name or ''} {self.changed_by_user.last_name or ''}".strip()
        return name or self.changed_by_user.email

    @property
    def changed_at(self) -> datetime:
        return self.created_at

    __table_args__ = (
        ForeignKeyConstraint(
            ["issue_id", "tenant_id"],
            ["issues.id", "issues.tenant_id"],
            ondelete="CASCADE",
            name="fk_ih_issue"
        ),
        Index("idx_history_issue_timeline", "tenant_id", "issue_id", "created_at"),
    )


class IssueAssignee(Base):
    __tablename__ = "issue_assignees"
    __table_args__ = (
        UniqueConstraint("issue_id", "user_id", name="uq_issue_assignees_issue_user"),
        {"extend_existing": True}
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False)
    issue_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("issues.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    assigned_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    issue = relationship("Issue", back_populates="assignees_list")
    user = relationship("User")


class IssueTeam(Base):
    __tablename__ = "issue_teams"
    __table_args__ = (
        UniqueConstraint("issue_id", "team_id", name="uq_issue_teams_issue_team"),
        {"extend_existing": True}
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False)
    issue_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("issues.id", ondelete="CASCADE"), nullable=False)
    team_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("teams.id", ondelete="CASCADE"), nullable=False)
    assigned_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    issue = relationship("Issue", back_populates="teams_list")
    team = relationship("Team")
