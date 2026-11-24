"""
Approval Configuration API — tenant-scoped ordered multi-step approval rules for entities & events.
"""
from typing import List, Optional, Tuple
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import get_current_tenant_id, require_any_permission
from models.approval_config import ApprovalConfig
from models.role import Role
from models.user import User

router = APIRouter()

VALID_ENTITY_TYPES = {"ISSUE", "BUG", "TEST_CASE", "TEST_RUN", "PROJECT", "TIMESHEET"}


def _validate_tenant_role_ids(raw_ids: list, tenant_id: UUID, db: Session) -> List[str]:
    clean_ids: List[str] = []
    seen = set()
    for raw in raw_ids:
        try:
            rid = UUID(str(raw))
        except (ValueError, TypeError):
            raise HTTPException(status_code=400, detail=f"Invalid role ID '{raw}'")
        rid_str = str(rid)
        if rid_str in seen:
            continue
        role = db.query(Role).filter(Role.id == rid, Role.tenant_id == tenant_id).first()
        if not role:
            raise HTTPException(
                status_code=400,
                detail=f"Approver role '{rid_str}' not found in this tenant",
            )
        seen.add(rid_str)
        clean_ids.append(rid_str)
    return clean_ids


def _normalize_and_validate_steps(
    body: dict,
    tenant_id: UUID,
    db: Session,
    fallback_require_all: bool = False,
) -> Tuple[List[dict], List[str]]:
    raw_steps = body.get("approval_steps")
    if isinstance(raw_steps, list):
        if len(raw_steps) == 0:
            raise HTTPException(status_code=422, detail="At least one approval step is required")
        normalized_steps: List[dict] = []
        flattened_roles: List[str] = []
        seen_flat = set()
        for idx, step in enumerate(raw_steps, start=1):
            if not isinstance(step, dict):
                raise HTTPException(status_code=422, detail="Each approval step must be an object")
            role_ids = _validate_tenant_role_ids(step.get("approver_role_ids") or [], tenant_id, db)
            if not role_ids:
                raise HTTPException(status_code=422, detail=f"Step {idx} must include at least one approver role")
            raw_rule = str(step.get("rule_type") or ("ALL" if fallback_require_all else "ANY")).upper()
            rule_type = "ALL" if raw_rule == "ALL" else "ANY"
            normalized_steps.append(
                {
                    "step_order": idx,
                    "rule_type": rule_type,
                    "approver_role_ids": role_ids,
                }
            )
            for rid_str in role_ids:
                if rid_str not in seen_flat:
                    seen_flat.add(rid_str)
                    flattened_roles.append(rid_str)
        return normalized_steps, flattened_roles

    role_ids = _validate_tenant_role_ids(body.get("approver_role_ids") or [], tenant_id, db)
    if not role_ids:
        return [], []
    rule_type = "ALL" if fallback_require_all else "ANY"
    return (
        [
            {
                "step_order": 1,
                "rule_type": rule_type,
                "approver_role_ids": role_ids,
            }
        ],
        role_ids,
    )


def _config_to_dict(c: ApprovalConfig, db: Session) -> dict:
    raw_steps = list(c.approval_steps or [])
    if not raw_steps and c.approver_role_ids:
        raw_steps = [
            {
                "step_order": 1,
                "rule_type": "ALL" if c.require_all else "ANY",
                "approver_role_ids": list(c.approver_role_ids),
            }
        ]

    # Preload referenced roles cleanly
    needed_ids = []
    for st in raw_steps:
        needed_ids.extend(st.get("approver_role_ids") or [])
    for rid in (c.approver_role_ids or []):
        needed_ids.append(rid)

    role_map = {}
    valid_uuids = []
    for rid in needed_ids:
        try:
            valid_uuids.append(UUID(str(rid)))
        except (ValueError, TypeError):
            pass
    if valid_uuids:
        for role in db.query(Role).filter(Role.id.in_(valid_uuids)).all():
            role_map[str(role.id)] = {"id": str(role.id), "role_name": role.role_name}

    resolved_steps = []
    for idx, st in enumerate(sorted(raw_steps, key=lambda x: int(x.get("step_order", 1))), start=1):
        step_rids = [str(r) for r in (st.get("approver_role_ids") or [])]
        step_roles = [role_map[rid] for rid in step_rids if rid in role_map]
        resolved_steps.append(
            {
                "step_order": idx,
                "rule_type": str(st.get("rule_type") or "ANY").upper(),
                "approver_role_ids": step_rids,
                "approver_roles": step_roles,
            }
        )

    flat_rids = [str(r) for r in (c.approver_role_ids or [])]
    approver_roles = [role_map[rid] for rid in flat_rids if rid in role_map]

    return {
        "id": str(c.id),
        "tenant_id": str(c.tenant_id),
        "entity_type": c.entity_type,
        "event_name": c.event_name,
        "approver_role_ids": flat_rids,
        "approver_roles": approver_roles,
        "approval_steps": resolved_steps,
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
    event_name = (body.get("event_name") or "").strip().lower()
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

    is_active = bool(body.get("is_active", True))
    require_all = bool(body.get("require_all", False))
    steps, flat_roles = _normalize_and_validate_steps(body, tenant_id, db, fallback_require_all=require_all)

    if is_active and not flat_roles:
        raise HTTPException(status_code=422, detail="At least one approver role is required for an active rule")

    config = ApprovalConfig(
        tenant_id=tenant_id,
        entity_type=entity_type,
        event_name=event_name,
        approver_role_ids=flat_roles,
        approval_steps=steps,
        require_all=require_all,
        min_approvals=max(1, int(body.get("min_approvals", 1))),
        is_active=is_active,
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

    if "entity_type" in body and body["entity_type"]:
        next_entity = str(body["entity_type"]).upper()
        if next_entity not in VALID_ENTITY_TYPES:
            raise HTTPException(status_code=422, detail=f"entity_type must be one of: {', '.join(VALID_ENTITY_TYPES)}")
        config.entity_type = next_entity

    if "event_name" in body and body["event_name"]:
        config.event_name = str(body["event_name"]).strip().lower()

    duplicate = db.query(ApprovalConfig).filter(
        ApprovalConfig.tenant_id == tenant_id,
        ApprovalConfig.entity_type == config.entity_type,
        ApprovalConfig.event_name == config.event_name,
        ApprovalConfig.id != config.id,
    ).first()
    if duplicate:
        raise HTTPException(
            status_code=409,
            detail=f"Approval config for {config.entity_type}/{config.event_name} already exists",
        )

    if "require_all" in body:
        config.require_all = bool(body["require_all"])

    if "approval_steps" in body or "approver_role_ids" in body:
        steps, flat_roles = _normalize_and_validate_steps(
            body,
            tenant_id,
            db,
            fallback_require_all=config.require_all,
        )
        config.approval_steps = steps
        config.approver_role_ids = flat_roles

    if "min_approvals" in body:
        config.min_approvals = max(1, int(body["min_approvals"]))

    if "is_active" in body:
        config.is_active = bool(body["is_active"])

    if config.is_active and not (config.approver_role_ids or config.approval_steps):
        raise HTTPException(status_code=422, detail="At least one approver role is required for an active rule")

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
