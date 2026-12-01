import uuid
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import get_current_user, require_active_role, require_platform_admin

from models.plan import Plan
from schemas.plan import PlanCreate, PlanUpdate, PlanStatusUpdate, PlanResponse
from services.plan_service import PlanService
from services.audit_service import AuditService, compute_diff

router = APIRouter()


@router.get(
    "",
    summary="List all plans",
    description="Retrieve all available subscription plans"
)
def list_plans(
    db: Session = Depends(get_db),
    current_user=Depends(require_active_role)
):
    return PlanService.get_plans(db)


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    summary="Create a new subscription plan",
    dependencies=[Depends(require_platform_admin)]
)
def create_plan(
    data: PlanCreate,
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin)
):
    plan = PlanService.create_plan(db, data)
    AuditService.log(
        db,
        action="plan.created",
        scope="platform",
        category="billing",
        user=current_user,
        severity="info",
        entity_type="plan",
        entity_id=plan.id,
        entity_name=plan.name,
        summary=f"Created subscription plan '{plan.name}' ({plan.code})",
        new_values={
            "name": plan.name,
            "code": plan.code,
            "base_price_monthly": float(plan.base_price_monthly),
            "max_employees": plan.max_employees,
            "max_admins": plan.max_admins,
        },
        status_code=201,
        commit=True,
    )
    return plan


@router.patch(
    "/{plan_id}/status",
    summary="Toggle plan active status",
    dependencies=[Depends(require_platform_admin)]
)
def update_plan_status(
    plan_id: uuid.UUID,
    data: PlanStatusUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin)
):
    plan = PlanService.update_plan_status(db, plan_id, data.is_active)
    AuditService.log(
        db,
        action="plan.status_changed",
        scope="platform",
        category="billing",
        user=current_user,
        severity="info" if plan.is_active else "warning",
        entity_type="plan",
        entity_id=plan.id,
        entity_name=plan.name,
        summary=f"{'Activated' if plan.is_active else 'Deactivated'} subscription plan '{plan.name}'",
        old_values={"is_active": not plan.is_active},
        new_values={"is_active": plan.is_active},
        status_code=200,
        commit=True,
    )
    return plan


@router.put(
    "/{plan_id}",
    summary="Update plan details",
    dependencies=[Depends(require_platform_admin)]
)
def update_plan(
    plan_id: uuid.UUID,
    data: PlanUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(require_platform_admin)
):
    existing = db.query(Plan).filter(Plan.id == plan_id).first()
    old_snap = {
        "name": existing.name,
        "base_price_monthly": float(existing.base_price_monthly),
        "base_price_yearly": float(existing.base_price_yearly),
        "max_employees": existing.max_employees,
        "max_admins": existing.max_admins,
        "modules": existing.modules or [],
    } if existing else {}
    plan = PlanService.update_plan(db, plan_id, data)
    new_snap = {
        "name": plan.name,
        "base_price_monthly": float(plan.base_price_monthly),
        "base_price_yearly": float(plan.base_price_yearly),
        "max_employees": plan.max_employees,
        "max_admins": plan.max_admins,
        "modules": plan.modules or [],
    }
    old_diff, new_diff = compute_diff(old_snap, new_snap)
    AuditService.log(
        db,
        action="plan.updated",
        scope="platform",
        category="billing",
        user=current_user,
        severity="info",
        entity_type="plan",
        entity_id=plan.id,
        entity_name=plan.name,
        summary=f"Updated subscription plan '{plan.name}'",
        old_values=old_diff,
        new_values=new_diff,
        status_code=200,
        commit=True,
    )
    return plan
