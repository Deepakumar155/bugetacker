
import uuid
from datetime import datetime

from sqlalchemy import (
    String,
    Boolean,
    DateTime,
    ForeignKey,
    CheckConstraint,
    Index,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core.database import Base


class User(Base):
    __tablename__ = "users"

    # Primary key
    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4
    )

    # User information
    first_name: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )

    last_name: Mapped[str] = mapped_column(
        String(100),
        nullable=False
    )

    email: Mapped[str] = mapped_column(
        String(255),
        nullable=False
    )

    password_hash: Mapped[str] = mapped_column(
        String(255),
        nullable=False
    )

    phone_number: Mapped[str | None] = mapped_column(
        String(20),
        nullable=True
    )

    # Tenant reference
    # NULL for platform administrators
    tenant_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("tenants.id", ondelete="RESTRICT"),
        nullable=True
    )

    # Role reference
    role_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("roles.id", ondelete="RESTRICT"),
        nullable=False
    )

    # User status
    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        server_default=text("true"),
        nullable=False
    )

    is_platform_admin: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default=text("false"),
        nullable=False
    )

    is_email_verified: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default=text("false"),
        nullable=False
    )

    must_change_password: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        server_default=text("true"),
        nullable=False
    )

    # Demo user configuration
    is_demo: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default=text("false"),
        nullable=False
    )

    demo_expires_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True
    )

    demo_notes: Mapped[str | None] = mapped_column(
        String(500),
        nullable=True
    )

    # Timestamps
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
    tenant: Mapped["Tenant | None"] = relationship(
        "Tenant",
        back_populates="users"
    )

    role: Mapped["Role"] = relationship(
        "Role",
        back_populates="users"
    )

    # Database constraints and indexes
    __table_args__ = (

        # Platform admin must not belong to a tenant.
        # Tenant users must belong to a tenant.
        CheckConstraint(
            """
            (
                is_platform_admin = TRUE
                AND tenant_id IS NULL
            )
            OR
            (
                is_platform_admin = FALSE
                AND tenant_id IS NOT NULL
            )
            """,
            name="ck_user_platform_admin_tenant"
        ),

        # Unique email within each tenant
        Index(
            "uq_users_tenant_email_lower",
            tenant_id,
            func.lower(email),
            unique=True,
            postgresql_where=text("tenant_id IS NOT NULL")
        ),

        # Unique email for platform administrators
        Index(
            "uq_users_global_email_lower",
            func.lower(email),
            unique=True,
            postgresql_where=text("tenant_id IS NULL")
        ),

        # Fast lookup for demo users and expiry checks
        Index(
            "ix_users_demo_expires",
            is_demo,
            demo_expires_at,
        ),
    )
