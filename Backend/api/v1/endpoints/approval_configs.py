"""
Approval Configuration API — tenant-scoped approval rules for entities & events.
"""
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import get_current_tenant_id, require_any_permission
from models.user import User
from models.approval_config import ApprovalConfig
from models.role import Role

router = APIRouter()

VALID_ENTITY_TYPES = {"ISSUE", "BUG", "TEST_CASE", "TEST_RUN", "PROJECT", "TIMESHEET"}


def _config_to_dict(c: ApprovalConfig, db: Session) -> dict:
    # Resolve role names from IDs
    approver_roles = []
    for role_id in (c.approver_role_ids or []):
        role = db.query(Role).filter(Role.id == role_id).first()
        if role:
            approver_roles.append({"id": str(role.id), "role_name": role.role_name})
    return {
        "id": str(c.id),
        "tenant_id": str(c.tenant_id),
        "entity_type": c.entity_type,
        "event_name": c.event_name,
        "approver_role_ids": c.approver_role_ids,
        "approver_roles": approver_roles,
        "require_all": c.require_all,
        "min_approvals": c.min_approvals,
        "is_active": c.is_active,
        "created_at": c.created_at.isoformat(),
        "updated_at": c.updated_at.isoformat(),
    }


@router.get("", summary="List all approval configurations")
def list_approval_configs(
    entity_type: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "approval:read", "approval:manage")),
):
    q = db.query(ApprovalConfig).filter(ApprovalConfig.tenant_id == tenant_id)
    if entity_type:
        q = q.filter(ApprovalConfig.entity_type == entity_type.upper())
    configs = q.order_by(ApprovalConfig.entity_type, ApprovalConfig.event_name).all()
    return [_config_to_dict(c, db) for c in configs]


@router.post("", status_code=status.HTTP_201_CREATED, summary="Create approval configuration")
def create_approval_config(
    body: dict,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "approval:manage")),
):
    entity_type = (body.get("entity_type") or "").upper()
    event_name = (body.get("event_name") or "").strip()
    if not entity_type or entity_type not in VALID_ENTITY_TYPES:
        raise HTTPException(status_code=422, detail=f"entity_type must be one of: {', '.join(VALID_ENTITY_TYPES)}")
    if not event_name:
        raise HTTPException(status_code=422, detail="event_name is required")

    existing = db.query(ApprovalConfig).filter(
        ApprovalConfig.tenant_id == tenant_id,
        ApprovalConfig.entity_type == entity_type,
        ApprovalConfig.event_name == event_name,
    ).first()
    if existing:
        raise HTTPException(status_code=409, detail=f"Approval config for {entity_type}/{event_name} already exists")

    config = ApprovalConfig(
        tenant_id=tenant_id,
        entity_type=entity_type,
        event_name=event_name,
        approver_role_ids=body.get("approver_role_ids") or [],
        require_all=bool(body.get("require_all", False)),
        min_approvals=max(1, int(body.get("min_approvals", 1))),
        is_active=bool(body.get("is_active", True)),
    )
    db.add(config)
    db.commit()
    db.refresh(config)
    return _config_to_dict(config, db)


@router.put("/{config_id}", summary="Update approval configuration")
def update_approval_config(
    config_id: UUID,
    body: dict,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "approval:manage")),
):
    config = db.query(ApprovalConfig).filter(ApprovalConfig.id == config_id, ApprovalConfig.tenant_id == tenant_id).first()
    if not config:
        raise HTTPException(status_code=404, detail="Approval config not found")

    if "approver_role_ids" in body:
        config.approver_role_ids = body["approver_role_ids"] or []
    if "require_all" in body:
        config.require_all = bool(body["require_all"])
    if "min_approvals" in body:
        config.min_approvals = max(1, int(body["min_approvals"]))
    if "is_active" in body:
        config.is_active = bool(body["is_active"])
    if "event_name" in body and body["event_name"]:
        config.event_name = body["event_name"].strip()

    db.commit()
    db.refresh(config)
    return _config_to_dict(config, db)


@router.delete("/{config_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete approval configuration")
def delete_approval_config(
    config_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "approval:manage")),
):
    config = db.query(ApprovalConfig).filter(ApprovalConfig.id == config_id, ApprovalConfig.tenant_id == tenant_id).first()
    if not config:
        raise HTTPException(status_code=404, detail="Approval config not found")
    db.delete(config)
    db.commit()
