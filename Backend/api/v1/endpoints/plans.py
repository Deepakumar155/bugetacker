import uuid
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import get_current_user, require_active_role, require_platform_admin

from schemas.plan import PlanCreate, PlanUpdate, PlanStatusUpdate, PlanResponse
from services.plan_service import PlanService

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
    return PlanService.create_plan(db, data)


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
    return PlanService.update_plan_status(db, plan_id, data.is_active)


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
    return PlanService.update_plan(db, plan_id, data)
