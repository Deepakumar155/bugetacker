import uuid
from datetime import datetime
from sqlalchemy import (
    String,
    Boolean,
    DateTime,
    ForeignKey,
    CheckConstraint,
    Index,
    Integer,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core.database import Base


class MasterDataOption(Base):
    """
    Consolidated 3-tier master data lookup table.
    Supports global defaults (tenant_id IS NULL, project_id IS NULL),
    tenant-level configurations (tenant_id IS NOT NULL, project_id IS NULL),
    and project-level overrides (tenant_id IS NOT NULL, project_id IS NOT NULL).
    """
    __tablename__ = "master_data_options"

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
    category: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        index=True
    )
    code: Mapped[str] = mapped_column(
        String(50),
        nullable=False
    )
    display_name: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )
    color_hex: Mapped[str | None] = mapped_column(
        String(7),
        nullable=True
    )
    icon: Mapped[str | None] = mapped_column(
        String(50),
        nullable=True
    )
    sort_order: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False
    )
    is_system: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False
    )
    metadata_: Mapped[dict] = mapped_column(
        "metadata",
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
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False
    )

    tenant = relationship("Tenant", foreign_keys=[tenant_id])

    __table_args__ = (
        CheckConstraint(
            "tenant_id IS NOT NULL OR project_id IS NULL",
            name="chk_mdo_tenant_project"
        ),
        CheckConstraint(
            "category IN ('ISSUE_TYPE', 'PRIORITY', 'SEVERITY', 'TEST_STATUS', 'EXECUTION_TYPE')",
            name="chk_mdo_category"
        ),
        UniqueConstraint(
            "category", "code", "tenant_id", "project_id",
            name="uq_mdo_hierarchy",
            postgresql_nulls_not_distinct=True
        ),
        UniqueConstraint(
            "id", "tenant_id",
            name="uq_mdo_id_tenant"
        ),
        Index(
            "idx_mdo_lookup",
            "category", "is_active", "tenant_id", "project_id"
        ),
    )


class FieldDefinition(Base):
    """
    Dynamic custom field definitions for Issues, Bugs, and Test Cases.
    Supports 3-tier hierarchy and declarative JSONB validation rules.
    """
    __tablename__ = "field_definitions"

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
    entity_type: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
        index=True
    )
    field_key: Mapped[str] = mapped_column(
        String(50),
        nullable=False
    )
    field_label: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )
    field_type: Mapped[str] = mapped_column(
        String(30),
        nullable=False
    )
    is_required: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        nullable=False
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False
    )
    default_value: Mapped[dict | list | str | int | float | bool | None] = mapped_column(
        JSONB,
        nullable=True
    )
    validation_rules: Mapped[dict] = mapped_column(
        JSONB,
        default=dict,
        server_default=text("'{}'::jsonb"),
        nullable=False
    )
    sort_order: Mapped[int] = mapped_column(
        Integer,
        default=0,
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

    __table_args__ = (
        CheckConstraint(
            "tenant_id IS NOT NULL OR project_id IS NULL",
            name="chk_fd_tenant_project"
        ),
        CheckConstraint(
            "field_type IN ('STRING', 'INTEGER', 'DECIMAL', 'BOOLEAN', 'DATE', 'SINGLE_SELECT', 'MULTI_SELECT', 'URL')",
            name="chk_fd_field_type"
        ),
        CheckConstraint(
            "entity_type IN ('ISSUE', 'BUG', 'TEST_CASE')",
            name="chk_fd_entity_type"
        ),
        CheckConstraint(
            "field_key ~ '^[a-z][a-z0-9_]{1,49}$'",
            name="chk_fd_key_format"
        ),
        UniqueConstraint(
            "entity_type", "field_key", "tenant_id", "project_id",
            name="uq_fd_hierarchy",
            postgresql_nulls_not_distinct=True
        ),
        UniqueConstraint(
            "id", "tenant_id",
            name="uq_fd_id_tenant"
        ),
        Index(
            "idx_fd_lookup",
            "entity_type", "is_active", "tenant_id", "project_id"
        ),
    )
