import uuid
from decimal import Decimal
from datetime import date, datetime
from typing import Optional, List
from sqlalchemy import (
    String,
    Date,
    DateTime,
    ForeignKey,
    Numeric,
    Text,
    CheckConstraint,
    Index,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core.database import Base


class Timesheet(Base):
    """
    Timesheet entity representing a periodic aggregation of work logs for approval.
    """
    __tablename__ = "timesheets"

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
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    period_start: Mapped[date] = mapped_column(
        Date,
        nullable=False
    )
    period_end: Mapped[date] = mapped_column(
        Date,
        nullable=False
    )
    total_hours: Mapped[Decimal] = mapped_column(
        Numeric(7, 2),
        default=Decimal("0.00"),
        nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(30),
        default="DRAFT",
        nullable=False,
        index=True
    )  # DRAFT, SUBMITTED, APPROVED, REJECTED
    submitted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True
    )
    approved_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True
    )
    approved_by_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True
    )
    approver_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True
    )
    approver_role_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("roles.id", ondelete="SET NULL"),
        nullable=True
    )
    rejection_reason: Mapped[str | None] = mapped_column(
        Text,
        nullable=True
    )
    notes: Mapped[str | None] = mapped_column(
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
    tenant = relationship("Tenant", foreign_keys=[tenant_id])
    user = relationship("User", foreign_keys=[user_id])
    approved_by = relationship("User", foreign_keys=[approved_by_id])
    approver_user = relationship("User", foreign_keys=[approver_user_id])
    approver_role = relationship("Role", foreign_keys=[approver_role_id])
    time_logs: Mapped[List["TimeLog"]] = relationship(
        "TimeLog",
        back_populates="timesheet",
        foreign_keys="TimeLog.timesheet_id"
    )

    __table_args__ = (
        CheckConstraint("total_hours >= 0", name="chk_timesheet_hours"),
        CheckConstraint("period_end >= period_start", name="chk_timesheet_period"),
        Index("idx_timesheets_tenant_user", "tenant_id", "user_id"),
        Index("idx_timesheets_status", "tenant_id", "status"),
        Index("idx_timesheets_period", "tenant_id", "period_start", "period_end"),
    )


class TimeLog(Base):
    """
    Time tracking entity recording work logged by users against issues and bugs.
    """
    __tablename__ = "time_logs"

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
    issue_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("issues.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )
    timesheet_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("timesheets.id", ondelete="SET NULL"),
        nullable=True,
        index=True
    )
    spent_date: Mapped[date] = mapped_column(
        Date,
        default=date.today,
        nullable=False
    )
    hours: Mapped[Decimal] = mapped_column(
        Numeric(6, 2),
        nullable=False
    )
    activity_type: Mapped[str] = mapped_column(
        String(50),
        default="Bug Fixing",
        nullable=False
    )
    description: Mapped[str | None] = mapped_column(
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
    tenant = relationship("Tenant", foreign_keys=[tenant_id])
    issue = relationship("Issue", foreign_keys=[issue_id], backref="time_logs")
    user = relationship("User", foreign_keys=[user_id])
    timesheet: Mapped[Optional["Timesheet"]] = relationship(
        "Timesheet",
        back_populates="time_logs",
        foreign_keys=[timesheet_id]
    )

    __table_args__ = (
        CheckConstraint("hours > 0", name="chk_time_logs_positive_hours"),
        Index("idx_time_logs_tenant_date", "tenant_id", "spent_date"),
        Index("idx_time_logs_issue", "tenant_id", "issue_id"),
        Index("idx_time_logs_user", "tenant_id", "user_id"),
        Index("idx_time_logs_project", "tenant_id", "project_id"),
        Index("idx_time_logs_timesheet", "tenant_id", "timesheet_id"),
    )
