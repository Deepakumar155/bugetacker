
import calendar
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import require_platform_admin
from models.tenant import Tenant
from models.tenant_subscription import TenantSubscription
from models.plan import Plan
from schemas.tenant_subscription import (
    TenantSubscriptionUpdate,
    TenantTrialCreate,
    TenantSubscriptionResponse,
)


router = APIRouter()


def add_billing_period(start: datetime, billing_cycle: str) -> datetime:
    """Add one calendar month or year, handling month-end dates."""
    if billing_cycle == "yearly":
        year = start.year + 1
        month = start.month
    else:
        year = start.year + (1 if start.month == 12 else 0)
        month = 1 if start.month == 12 else start.month + 1

    day = min(start.day, calendar.monthrange(year, month)[1])

    return start.replace(year=year, month=month, day=day)


def get_tenant_or_404(db: Session, tenant_id: uuid.UUID) -> Tenant:
    tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()

    if not tenant:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tenant not found",
        )

    return tenant


def get_plan_or_404(db: Session, plan_id: uuid.UUID) -> Plan:
    plan = db.query(Plan).filter(
        Plan.id == plan_id,
        Plan.is_active.is_(True),
    ).first()

    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Active subscription plan not found",
        )

    return plan


@router.get(
    "/tenants/{tenant_id}",
    response_model=TenantSubscriptionResponse,
    summary="Get tenant subscription",
    dependencies=[Depends(require_platform_admin)],
)
def get_tenant_subscription(
    tenant_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin),
):
    get_tenant_or_404(db, tenant_id)

    subscription = db.query(TenantSubscription).filter(
        TenantSubscription.tenant_id == tenant_id
    ).first()

    if not subscription:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Subscription has not been configured for this tenant",
        )

    return subscription


@router.put(
    "/tenants/{tenant_id}",
    response_model=TenantSubscriptionResponse,
    summary="Create or update tenant billing settings",
    dependencies=[Depends(require_platform_admin)],
)
def upsert_tenant_subscription(
    tenant_id: uuid.UUID,
    data: TenantSubscriptionUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin),
):
    tenant = get_tenant_or_404(db, tenant_id)

    subscription = db.query(TenantSubscription).filter(
        TenantSubscription.tenant_id == tenant_id
    ).first()

    plan = None
    if data.plan_id is not None:
        plan = get_plan_or_404(db, data.plan_id)
        tenant.plan_id = plan.id

    now = datetime.now(timezone.utc)

    if not subscription:
        subscription = TenantSubscription(
            tenant_id=tenant_id,
            plan_id=data.plan_id or tenant.plan_id,
            billing_cycle=data.billing_cycle,
            currency=data.currency,
            purchased_seats=data.purchased_seats,
            subscription_status="active",
            payment_status="pending",
            subscription_start_date=now,
            current_period_start=now,
        )
        db.add(subscription)
    else:
        subscription.billing_cycle = data.billing_cycle
        subscription.currency = data.currency

        if data.plan_id is not None:
            subscription.plan_id = data.plan_id

        subscription.updated_at = now

    if data.purchased_seats is not None:
        subscription.purchased_seats = data.purchased_seats
        tenant.max_employees = data.purchased_seats

    # Set a billing period only for active subscriptions.
    if subscription.subscription_status == "active":
        subscription.current_period_start = (
            subscription.current_period_start or now
        )
        subscription.current_period_end = add_billing_period(
            subscription.current_period_start,
            subscription.billing_cycle,
        )
        subscription.next_billing_date = subscription.current_period_end

    try:
        db.commit()
        db.refresh(subscription)
    except Exception:
        db.rollback()
        raise

    return subscription


@router.post(
    "/tenants/{tenant_id}/trial",
    response_model=TenantSubscriptionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Start tenant trial",
    dependencies=[Depends(require_platform_admin)],
)
def start_tenant_trial(
    tenant_id: uuid.UUID,
    data: TenantTrialCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin),
):
    tenant = get_tenant_or_404(db, tenant_id)
    plan = get_plan_or_404(db, data.plan_id)

    subscription = db.query(TenantSubscription).filter(
        TenantSubscription.tenant_id == tenant_id
    ).first()

    if subscription and subscription.subscription_status == "trialing":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Tenant already has an active trial",
        )

    now = datetime.now(timezone.utc)
    trial_end = now + timedelta(days=data.duration_days)

    if not subscription:
        subscription = TenantSubscription(tenant_id=tenant_id)
        db.add(subscription)

    tenant.plan_id = plan.id

    if data.purchased_seats is not None:
        tenant.max_employees = data.purchased_seats

    subscription.plan_id = plan.id
    subscription.billing_cycle = data.billing_cycle
    subscription.currency = data.currency
    subscription.purchased_seats = data.purchased_seats
    subscription.subscription_status = "trialing"
    subscription.payment_status = "pending"
    subscription.trial_start_date = now
    subscription.trial_end_date = trial_end
    subscription.trial_action = data.trial_action
    subscription.subscription_start_date = now
    subscription.current_period_start = now
    subscription.current_period_end = trial_end
    subscription.next_billing_date = trial_end

    try:
        db.commit()
        db.refresh(subscription)
    except Exception:
        db.rollback()
        raise

    return subscription


@router.patch(
    "/tenants/{tenant_id}/status",
    response_model=TenantSubscriptionResponse,
    summary="Update tenant subscription status",
    dependencies=[Depends(require_platform_admin)],
)
def update_subscription_status(
    tenant_id: uuid.UUID,
    subscription_status: str,
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin),
):
    allowed_statuses = {
        "active", "paused", "cancelled", "suspended"
    }

    if subscription_status not in allowed_statuses:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Status must be one of: {', '.join(sorted(allowed_statuses))}",
        )

    get_tenant_or_404(db, tenant_id)

    subscription = db.query(TenantSubscription).filter(
        TenantSubscription.tenant_id == tenant_id
    ).first()

    if not subscription:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Subscription not found",
        )

    subscription.subscription_status = subscription_status

    try:
        db.commit()
        db.refresh(subscription)
    except Exception:
        db.rollback()
        raise

    return subscription
