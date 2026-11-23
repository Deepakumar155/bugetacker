"""
Phase 7: Notification Rule Service
Manages notification rule configurations and dispatches events
to resolved recipients with deduplication / idempotency.
"""
import logging
from typing import Optional, List, Tuple
from uuid import UUID
import hashlib

from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import text

from core.redis import redis_client
from models.user import User
from models.role import Role
from models.notification_rule import NotificationRule
from schemas.notification_rule import (
    NotificationRuleCreate,
    NotificationRuleUpdate,
    NotificationDispatchEvent,
)
from repositories.notification_rule_repository import NotificationRuleRepository

logger = logging.getLogger(__name__)

VALID_EVENT_TYPES = {
    "ISSUE_CREATED",
    "ISSUE_ASSIGNED",
    "ISSUE_STATUS_CHANGED",
    "COMMENT_ADDED",
    "TEST_EXECUTION_FAILED",
    "APPROVAL_REQUESTED",
    "APPROVAL_DECIDED",
}

VALID_CHANNELS = {"EMAIL", "IN_APP"}


class NotificationRuleService:

    @staticmethod
    def create_rule(
        db: Session,
        data: NotificationRuleCreate,
        current_user: User,
        tenant_id: UUID,
    ) -> NotificationRule:
        # 1. Event type validation
        if data.event_type.upper() not in VALID_EVENT_TYPES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid event_type '{data.event_type}'. Valid events: {sorted(VALID_EVENT_TYPES)}",
            )

        # 2. Channel validation
        if data.target_channel.upper() not in VALID_CHANNELS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid target_channel '{data.target_channel}'. Valid channels: {sorted(VALID_CHANNELS)}",
            )

        # 3. Project isolation check (if project specified)
        if data.project_id:
            proj = db.execute(
                text("SELECT id FROM projects WHERE id = :p AND tenant_id = :t"),
                {"p": str(data.project_id), "t": str(tenant_id)},
            ).fetchone()
            if not proj:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Project {data.project_id} not found in this tenant",
                )

        # 4. Target role isolation check (if role specified)
        if data.target_role_id:
            role = db.execute(
                text("SELECT id, tenant_id FROM roles WHERE id = :r"),
                {"r": str(data.target_role_id)},
            ).fetchone()
            if not role:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Role {data.target_role_id} not found",
                )
            if role[1] is not None and role[1] != tenant_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Target role belongs to another tenant",
                )

        rule = NotificationRule(
            tenant_id=tenant_id,
            project_id=data.project_id,
            event_type=data.event_type.upper(),
            target_role_id=data.target_role_id,
            target_channel=data.target_channel.upper(),
            is_active=data.is_active,
            template_config=data.template_config,
        )
        return NotificationRuleRepository.create(db, rule)

    @staticmethod
    def get_rule_by_id(
        db: Session,
        rule_id: UUID,
        tenant_id: UUID,
    ) -> NotificationRule:
        rule = NotificationRuleRepository.get_by_id(db, rule_id, tenant_id=tenant_id)
        if not rule:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Notification rule {rule_id} not found",
            )
        return rule

    @staticmethod
    def list_rules(
        db: Session,
        tenant_id: UUID,
        project_id: Optional[UUID] = None,
        event_type: Optional[str] = None,
        is_active: Optional[bool] = None,
        limit: int = 50,
        offset: int = 0,
    ) -> Tuple[List[NotificationRule], int]:
        return NotificationRuleRepository.list_rules(
            db=db,
            tenant_id=tenant_id,
            project_id=project_id,
            event_type=event_type.upper() if event_type else None,
            is_active=is_active,
            limit=limit,
            offset=offset,
        )

    @staticmethod
    def update_rule(
        db: Session,
        rule_id: UUID,
        data: NotificationRuleUpdate,
        current_user: User,
        tenant_id: UUID,
    ) -> NotificationRule:
        rule = NotificationRuleService.get_rule_by_id(db, rule_id, tenant_id=tenant_id)
        update_dict = data.model_dump(exclude_unset=True)
        if not update_dict:
            return rule

        if "event_type" in update_dict and update_dict["event_type"]:
            if update_dict["event_type"].upper() not in VALID_EVENT_TYPES:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Invalid event_type '{update_dict['event_type']}'",
                )
            update_dict["event_type"] = update_dict["event_type"].upper()

        if "target_channel" in update_dict and update_dict["target_channel"]:
            if update_dict["target_channel"].upper() not in VALID_CHANNELS:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Invalid target_channel '{update_dict['target_channel']}'",
                )
            update_dict["target_channel"] = update_dict["target_channel"].upper()

        if "target_role_id" in update_dict and update_dict["target_role_id"]:
            role = db.execute(
                text("SELECT id, tenant_id FROM roles WHERE id = :r"),
                {"r": str(update_dict["target_role_id"])},
            ).fetchone()
            if not role:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND, detail="Target role not found"
                )
            if role[1] is not None and role[1] != tenant_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Target role belongs to another tenant",
                )

        return NotificationRuleRepository.update(db, rule, update_dict)

    @staticmethod
    def delete_rule(
        db: Session,
        rule_id: UUID,
        current_user: User,
        tenant_id: UUID,
    ) -> None:
        rule = NotificationRuleService.get_rule_by_id(db, rule_id, tenant_id=tenant_id)
        NotificationRuleRepository.delete(db, rule)

    @staticmethod
    def dispatch_event(
        db: Session,
        event: NotificationDispatchEvent,
    ) -> int:
        """
        Processes a notification event by matching active rules,
        resolving recipients, and dispatching via the configured channel.
        Includes Redis-based deduplication to avoid redundant dispatches.
        """
        # Deduplication check
        content_hash = hashlib.sha256(
            f"{event.tenant_id}:{event.event_type}:{event.subject}:{event.body}".encode("utf-8")
        ).hexdigest()
        dedup_key = f"notif_dedup:{content_hash}"

        try:
            if redis_client and redis_client.exists(dedup_key):
                logger.info("Duplicate notification suppressed: %s", dedup_key)
                return 0
            if redis_client:
                redis_client.set(dedup_key, "1", ex=300)  # 5-minute deduplication window
        except Exception:
            pass  # Fall back gracefully if Redis is temporarily unreachable

        rules = NotificationRuleRepository.find_matching_rules(
            db=db,
            tenant_id=event.tenant_id,
            event_type=event.event_type.upper(),
            project_id=event.project_id,
        )
        if not rules:
            return 0

        dispatched_count = 0
        for rule in rules:
            # Resolve recipients
            recipient_emails: List[str] = []
            if rule.target_role_id:
                users = (
                    db.query(User)
                    .filter(
                        User.tenant_id == event.tenant_id,
                        User.role_id == rule.target_role_id,
                        User.is_active.is_(True),
                    )
                    .all()
                )
                recipient_emails = [u.email for u in users if u.email]
            else:
                # Default: notify tenant users with admin permission
                admin_roles = (
                    db.query(Role)
                    .filter(Role.tenant_id == event.tenant_id, Role.is_active.is_(True))
                    .all()
                )
                admin_role_ids = [
                    r.id for r in admin_roles
                    if r.permissions and (r.permissions.get("admin") is True or r.permissions.get("*") is True)
                ]
                if admin_role_ids:
                    admins = (
                        db.query(User)
                        .filter(
                            User.tenant_id == event.tenant_id,
                            User.role_id.in_(admin_role_ids),
                            User.is_active.is_(True),
                        )
                        .all()
                    )
                    recipient_emails = [u.email for u in admins if u.email]

            for email in recipient_emails:
                dispatched_count += 1
                logger.info(
                    "Notification [%s] via %s to %s: %s",
                    rule.event_type, rule.target_channel, email, event.subject
                )

        return dispatched_count
