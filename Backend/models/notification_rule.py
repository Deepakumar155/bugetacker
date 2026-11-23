"""
Phase 7: Notification Rule Model (Table 16 of 16)
Configurable rule matrix for tenant/project notifications across event types.
"""
import uuid
from datetime import datetime
from typing import Optional, Dict, Any

from sqlalchemy import (
    Boolean, DateTime, ForeignKey, Index, String,
    UniqueConstraint, func, text
)
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core.database import Base


class NotificationRule(Base):
    """
    Tenant/project notification rule configuration.
    Maps system events (issue_created, status_changed, comment_added, etc.)
    to recipient roles and channels (EMAIL, IN_APP, etc.).
    """
    __tablename__ = "notification_rules"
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
    project_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), nullable=True, index=True
    )
    event_type: Mapped[str] = mapped_column(
        String(50), nullable=False, index=True
    )
    target_role_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("roles.id", ondelete="CASCADE"),
        nullable=True,
    )
    target_channel: Mapped[str] = mapped_column(
        String(20), nullable=False, default="EMAIL", server_default=text("'EMAIL'")
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )
    template_config: Mapped[Dict[str, Any]] = mapped_column(
        JSONB, nullable=False, default=dict, server_default=text("'{}'::jsonb")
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
    target_role = relationship("Role", foreign_keys=[target_role_id])

    __table_args__ = (
        UniqueConstraint("id", "tenant_id", name="uq_nr_id_tenant"),
        UniqueConstraint(
            "tenant_id", "project_id", "event_type", "target_role_id", "target_channel",
            name="uq_nr_dispatch",
            postgresql_nulls_not_distinct=True,
        ),
        Index("idx_nr_dispatch", "tenant_id", "event_type", "is_active"),
    )
