
import uuid
from datetime import datetime

from sqlalchemy import (
    String,
    Integer,
    DateTime,
    Index,
    func,
    Boolean
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy import CheckConstraint

from core.database import Base


class Tenant(Base):
    __tablename__ = "tenants"

    # Primary key
    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4
    )

    # Tenant information
    tenant_name: Mapped[str] = mapped_column(
        String(200),
        nullable=False
    )

    slug: Mapped[str] = mapped_column(
        String(150),
        nullable=False
    )

    domain: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True
    )

    industry: Mapped[str | None] = mapped_column(
        String(150),
        nullable=True
    )

    email: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True
    )

    # Subscription / Plan
    plan_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        nullable=True
    )

    # Tenant limits
    max_employees: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True
    )

    max_admins: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True
    )

    # Status
    is_active: Mapped[bool] = mapped_column(Boolean,
        default=True,
        server_default="true",
        nullable=False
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
    users: Mapped[list["User"]] = relationship(
        "User",
        back_populates="tenant"
    )

    roles: Mapped[list["Role"]] = relationship(
        "Role",
        back_populates="tenant"
    )

    __table_args__ = (
        CheckConstraint(
            "max_employees IS NULL OR max_employees >= 0",
            name="ck_tenants_max_employees_nonnegative"
        ),
        CheckConstraint(
            "max_admins IS NULL OR max_admins >= 0",
            name="ck_tenants_max_admins_nonnegative"
        ),
        Index(
            "uq_tenants_slug_lower",
            func.lower(slug),
            unique=True
        ),
    )

