
import uuid
from datetime import datetime
from decimal import Decimal
from typing import Optional, TYPE_CHECKING

from sqlalchemy import (
    String,
    Integer,
    DateTime,
    Numeric,
    ForeignKey,
    Index,
    CheckConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core.database import Base

if TYPE_CHECKING:
    from models.tenant import Tenant
    from models.plan import Plan


class TenantSubscription(Base):
    __tablename__ = "tenant_subscriptions"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4
    )

    tenant_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("tenants.id", ondelete="CASCADE"),
        nullable=False,
        unique=True
    )

    plan_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("plans.id", ondelete="SET NULL"),
        nullable=True
    )

    # Billing configuration
    billing_cycle: Mapped[str] = mapped_column(
        String(20),
        default="monthly",
        server_default="monthly",
        nullable=False
    )

    currency: Mapped[str] = mapped_column(
        String(3),
        default="INR",
        server_default="INR",
        nullable=False
    )

    purchased_seats: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True
    )

    # Subscription status
    subscription_status: Mapped[str] = mapped_column(
        String(30),
        default="active",
        server_default="active",
        nullable=False
    )

    payment_status: Mapped[str] = mapped_column(
        String(30),
        default="pending",
        server_default="pending",
        nullable=False
    )

    # Trial configuration
    trial_start_date: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True
    )

    trial_end_date: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True
    )

    trial_action: Mapped[str | None] = mapped_column(
        String(30),
        nullable=True
    )

    # Subscription dates
    subscription_start_date: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True
    )

    current_period_start: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True
    )

    current_period_end: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True
    )

    next_billing_date: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True
    )

    paid_through_date: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True
    )

    # Payment amounts
    outstanding_amount: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=Decimal("0.00"),
        server_default="0",
        nullable=False
    )

    lifetime_paid: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        default=Decimal("0.00"),
        server_default="0",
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
    tenant: Mapped["Tenant"] = relationship(
        "Tenant",
        back_populates="subscription"
    )

    plan: Mapped[Optional["Plan"]] = relationship(
        "Plan",
        foreign_keys=[plan_id]
    )

    __table_args__ = (
        CheckConstraint(
            "billing_cycle IN ('monthly', 'yearly')",
            name="ck_subscription_billing_cycle"
        ),
        CheckConstraint(
            "currency IN ('INR', 'USD', 'SAR', 'BHD')",
            name="ck_subscription_currency"
        ),
        CheckConstraint(
            "purchased_seats IS NULL OR purchased_seats >= 0",
            name="ck_subscription_seats"
        ),
        CheckConstraint(
            "subscription_status IN "
            "('active', 'trialing', 'paused', 'cancelled', 'expired', 'suspended')",
            name="ck_subscription_status"
        ),
        CheckConstraint(
            "payment_status IN "
            "('paid', 'pending', 'overdue', 'failed', 'refunded')",
            name="ck_subscription_payment_status"
        ),
        CheckConstraint(
            "trial_action IS NULL OR trial_action IN ('pause_resume', 'cancel')",
            name="ck_subscription_trial_action"
        ),
        CheckConstraint(
            "outstanding_amount >= 0 AND lifetime_paid >= 0",
            name="ck_subscription_amounts"
        ),
        Index(
            "ix_tenant_subscriptions_status",
            "subscription_status"
        ),
        Index(
            "ix_tenant_subscriptions_next_billing",
            "next_billing_date"
        ),
    )
