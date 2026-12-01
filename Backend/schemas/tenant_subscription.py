
import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


BillingCycle = Literal["monthly", "yearly"]
BillingCurrency = Literal["INR", "USD", "SAR", "BHD"]
SubscriptionStatus = Literal[
    "active", "trialing", "paused",
    "cancelled", "expired", "suspended"
]
PaymentStatus = Literal[
    "paid", "pending", "overdue", "failed", "refunded"
]
TrialAction = Literal["pause_resume", "cancel"]


class TenantSubscriptionUpdate(BaseModel):
    plan_id: Optional[uuid.UUID] = None
    billing_cycle: BillingCycle = "monthly"
    currency: BillingCurrency = "INR"
    purchased_seats: Optional[int] = Field(default=None, ge=0)


class TenantTrialCreate(BaseModel):
    plan_id: uuid.UUID
    duration_days: int = Field(default=14, ge=1, le=365)
    trial_action: TrialAction = "pause_resume"
    billing_cycle: BillingCycle = "monthly"
    currency: BillingCurrency = "INR"
    purchased_seats: Optional[int] = Field(default=None, ge=0)


class TenantSubscriptionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    tenant_id: uuid.UUID
    plan_id: Optional[uuid.UUID]
    billing_cycle: str
    currency: str
    purchased_seats: Optional[int]
    subscription_status: str
    payment_status: str
    trial_start_date: Optional[datetime]
    trial_end_date: Optional[datetime]
    trial_action: Optional[str]
    subscription_start_date: Optional[datetime]
    current_period_start: Optional[datetime]
    current_period_end: Optional[datetime]
    next_billing_date: Optional[datetime]
    paid_through_date: Optional[datetime]
    outstanding_amount: Decimal
    lifetime_paid: Decimal
    created_at: datetime
    updated_at: datetime
