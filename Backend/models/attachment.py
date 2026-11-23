"""
Phase 7: Attachment Model (Table 10 of 16)
Stores metadata for file attachments on issues or test execution results.
Object contents reside in S3-compatible object storage.
"""
import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import (
    BigInteger, CheckConstraint, DateTime, ForeignKey,
    ForeignKeyConstraint, Index, String, func, text
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core.database import Base


class Attachment(Base):
    """
    Attachment metadata record. Exclusively targets either an issue or a test execution result.
    Enforces tenant boundaries via composite foreign keys.
    """
    __tablename__ = "attachments"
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
    issue_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), nullable=True, index=True
    )
    test_execution_result_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), nullable=True, index=True
    )
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    s3_bucket: Mapped[str] = mapped_column(String(100), nullable=False)
    s3_key: Mapped[str] = mapped_column(String(512), unique=True, nullable=False)
    sha256_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    uploaded_by_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    # Relationships
    tenant = relationship("Tenant", foreign_keys=[tenant_id])
    uploaded_by = relationship("User", foreign_keys=[uploaded_by_user_id])
    issue = relationship(
        "Issue",
        foreign_keys=[issue_id],
        primaryjoin="Attachment.issue_id == Issue.id",
    )
    test_execution_result = relationship(
        "TestExecutionResult",
        foreign_keys=[test_execution_result_id],
        primaryjoin="Attachment.test_execution_result_id == TestExecutionResult.id",
    )

    __table_args__ = (
        CheckConstraint(
            "num_nonnulls(issue_id, test_execution_result_id) = 1",
            name="chk_att_exclusive_target",
        ),
        CheckConstraint(
            "file_size_bytes > 0 AND file_size_bytes <= 26214400",
            name="chk_att_size_range",
        ),
        ForeignKeyConstraint(
            ["issue_id", "tenant_id"],
            ["issues.id", "issues.tenant_id"],
            ondelete="CASCADE",
            name="fk_att_issue",
        ),
        ForeignKeyConstraint(
            ["test_execution_result_id", "tenant_id"],
            ["test_execution_results.id", "test_execution_results.tenant_id"],
            ondelete="CASCADE",
            name="fk_att_execution",
        ),
        Index("idx_att_target", "tenant_id", "issue_id", "test_execution_result_id"),
    )
