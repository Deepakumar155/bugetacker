import uuid
from typing import List, Optional
from sqlalchemy.orm import Session
from sqlalchemy import func
from fastapi import HTTPException, status

from core.cache import cache_delete, cache_get_json, cache_set_json
from models.plan import Plan
from models.tenant import Tenant
from schemas.plan import PlanCreate, PlanUpdate, PlanResponse


class PlanService:

    @staticmethod
    def get_plans(db: Session) -> List[dict]:
        cache_key = "cache:plans:all"
        cached = cache_get_json(cache_key)
        if cached is not None:
            return cached

        # Fetch all plans with count of active/assigned tenants
        plans = db.query(Plan).order_by(Plan.display_order.asc(), Plan.created_at.asc()).all()
        
        # Subquery tenant counts
        tenant_counts = (
            db.query(Tenant.plan_id, func.count(Tenant.id).label("count"))
            .filter(Tenant.plan_id.isnot(None))
            .group_by(Tenant.plan_id)
            .all()
        )
        count_map = {row.plan_id: row.count for row in tenant_counts}

        results = []
        for p in plans:
            results.append({
                "id": str(p.id),
                "name": p.name,
                "code": p.code,
                "description": p.description or "",
                "price_per_employee": float(p.price_per_employee),
                "base_price_monthly": float(p.base_price_monthly),
                "base_price_yearly": float(p.base_price_yearly),
                "max_employees": p.max_employees,
                "max_admins": p.max_admins,
                "trial_days": p.trial_days,
                "display_order": p.display_order,
                "is_popular": p.is_popular,
                "is_custom": p.is_custom,
                "is_active": p.is_active,
                "modules": p.modules or [],
                "tenants_count": count_map.get(p.id, 0),
                "created_at": p.created_at,
                "updated_at": p.updated_at,
            })
        cache_set_json(cache_key, results, ttl_seconds=300)
        return results

    @staticmethod
    def create_plan(db: Session, data: PlanCreate) -> Plan:
        existing = db.query(Plan).filter(func.lower(Plan.code) == data.code.strip().lower()).first()
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Plan with code '{data.code}' already exists"
            )

        plan = Plan(
            name=data.name.strip(),
            code=data.code.strip().lower(),
            description=data.description,
            price_per_employee=data.price_per_employee,
            base_price_monthly=data.base_price_monthly,
            base_price_yearly=data.base_price_yearly,
            max_employees=data.max_employees,
            max_admins=data.max_admins,
            trial_days=data.trial_days,
            display_order=data.display_order,
            is_popular=data.is_popular,
            is_custom=data.is_custom,
            is_active=True,
            modules=data.modules or []
        )
        db.add(plan)
        db.commit()
        db.refresh(plan)
        cache_delete("cache:plans:all")
        return plan

    @staticmethod
    def update_plan_status(db: Session, plan_id: uuid.UUID, is_active: bool) -> Plan:
        plan = db.query(Plan).filter(Plan.id == plan_id).first()
        if not plan:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Plan not found"
            )
        plan.is_active = is_active
        db.commit()
        db.refresh(plan)
        cache_delete("cache:plans:all")
        return plan

    @staticmethod
    def update_plan(db: Session, plan_id: uuid.UUID, data: PlanUpdate) -> Plan:
        plan = db.query(Plan).filter(Plan.id == plan_id).first()
        if not plan:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Plan not found"
            )

        update_dict = data.model_dump(exclude_unset=True)
        for key, value in update_dict.items():
            setattr(plan, key, value)

        db.commit()
        db.refresh(plan)
        cache_delete("cache:plans:all")
        return plan
