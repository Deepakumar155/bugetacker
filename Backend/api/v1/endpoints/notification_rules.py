"""
Phase 7: Notification Rule API Endpoints
"""
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import (
    get_current_user,
    get_current_tenant_id,
    require_any_permission,
)
from models.user import User
from schemas.notification_rule import (
    NotificationRuleCreate,
    NotificationRuleUpdate,
    NotificationRuleResponse,
    PaginatedNotificationRulesResponse,
)
from services.notification_rule_service import NotificationRuleService
from services.audit_service import AuditService

router = APIRouter()


@router.post(
    "/notification-rules",
    response_model=NotificationRuleResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["Notification Rules"],
    summary="Create a notification rule",
)
def create_notification_rule(
    data: NotificationRuleCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission("notification_rules:manage", "notification_rules:create", "admin")),
    tenant_id: UUID = Depends(get_current_tenant_id),
):
    rule = NotificationRuleService.create_rule(db, data, current_user, tenant_id)
    AuditService.log(
        db,
        action="notification_rule.created",
        scope="tenant",
        category="configuration",
        user=current_user,
        tenant_id=tenant_id,
        severity="info",
        entity_type="notification_rule",
        entity_id=rule.id,
        entity_name=rule.event_type,
        summary=f"Created notification rule for '{rule.event_type}'",
        new_values=data.model_dump(mode="json"),
        status_code=201,
        commit=True,
    )
    return rule


@router.get(
    "/notification-rules",
    response_model=PaginatedNotificationRulesResponse,
    tags=["Notification Rules"],
    summary="List notification rules with filters",
)
def list_notification_rules(
    project_id: Optional[UUID] = Query(None),
    event_type: Optional[str] = Query(None),
    is_active: Optional[bool] = Query(None),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission("notification_rules:read", "notification_rules:manage", "admin")),
    tenant_id: UUID = Depends(get_current_tenant_id),
):
    items, total = NotificationRuleService.list_rules(
        db=db,
        tenant_id=tenant_id,
        project_id=project_id,
        event_type=event_type,
        is_active=is_active,
        limit=limit,
        offset=offset,
    )
    return PaginatedNotificationRulesResponse(total=total, limit=limit, offset=offset, items=items)


@router.get(
    "/notification-rules/{rule_id}",
    response_model=NotificationRuleResponse,
    tags=["Notification Rules"],
    summary="Get a notification rule by ID",
)
def get_notification_rule(
    rule_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission("notification_rules:read", "notification_rules:manage", "admin")),
    tenant_id: UUID = Depends(get_current_tenant_id),
):
    return NotificationRuleService.get_rule_by_id(db, rule_id, tenant_id)


@router.put(
    "/notification-rules/{rule_id}",
    response_model=NotificationRuleResponse,
    tags=["Notification Rules"],
    summary="Update a notification rule",
)
def update_notification_rule(
    rule_id: UUID,
    data: NotificationRuleUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission("notification_rules:manage", "notification_rules:update", "admin")),
    tenant_id: UUID = Depends(get_current_tenant_id),
):
    rule = NotificationRuleService.update_rule(db, rule_id, data, current_user, tenant_id)
    AuditService.log(
        db,
        action="notification_rule.updated",
        scope="tenant",
        category="configuration",
        user=current_user,
        tenant_id=tenant_id,
        severity="info",
        entity_type="notification_rule",
        entity_id=rule.id,
        entity_name=rule.event_type,
        summary=f"Updated notification rule '{rule.event_type}'",
        new_values=data.model_dump(exclude_unset=True, mode="json"),
        status_code=200,
        commit=True,
    )
    return rule


@router.delete(
    "/notification-rules/{rule_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["Notification Rules"],
    summary="Delete a notification rule",
)
def delete_notification_rule(
    rule_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission("notification_rules:manage", "notification_rules:delete", "admin")),
    tenant_id: UUID = Depends(get_current_tenant_id),
):
    NotificationRuleService.delete_rule(db, rule_id, current_user, tenant_id)
    AuditService.log(
        db,
        action="notification_rule.deleted",
        scope="tenant",
        category="configuration",
        user=current_user,
        tenant_id=tenant_id,
        severity="warning",
        entity_type="notification_rule",
        entity_id=rule_id,
        summary=f"Deleted notification rule {rule_id}",
        status_code=204,
        commit=True,
    )
