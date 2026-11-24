"""
ApprovalConfig model — tenant-scoped approval workflow configuration.
"""
import uuid
from datetime import datetime

from sqlalchemy import String, Boolean, Integer, DateTime, ForeignKey, func, text
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column

from core.database import Base


class ApprovalConfig(Base):
    __tablename__ = "approval_configs"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tenant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False)
    entity_type: Mapped[str] = mapped_column(String(50), nullable=False)   # ISSUE, BUG, TEST_CASE, TEST_RUN, PROJECT, TIMESHEET
    event_name: Mapped[str] = mapped_column(String(100), nullable=False)   # e.g. "close", "merge_to_production"
    approver_role_ids: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    approval_steps: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default=text("'[]'::jsonb"))
    require_all: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"), nullable=False)
    min_approvals: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=text("true"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)
