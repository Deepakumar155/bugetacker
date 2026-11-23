"""
Phase 7: Notification Rule Repository
Handles data access and hierarchical resolution for notification rules.
"""
from typing import Optional, List, Tuple, Dict, Any
from uuid import UUID
from sqlalchemy.orm import Session
from sqlalchemy import or_

from models.notification_rule import NotificationRule


class NotificationRuleRepository:

    @staticmethod
    def create(db: Session, rule: NotificationRule) -> NotificationRule:
        try:
            db.add(rule)
            db.commit()
            db.refresh(rule)
            return rule
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def get_by_id(
        db: Session, rule_id: UUID, tenant_id: Optional[UUID] = None
    ) -> Optional[NotificationRule]:
        query = db.query(NotificationRule).filter(NotificationRule.id == rule_id)
        if tenant_id:
            query = query.filter(NotificationRule.tenant_id == tenant_id)
        return query.first()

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
        query = db.query(NotificationRule).filter(NotificationRule.tenant_id == tenant_id)
        if project_id is not None:
            query = query.filter(NotificationRule.project_id == project_id)
        if event_type:
            query = query.filter(NotificationRule.event_type == event_type)
        if is_active is not None:
            query = query.filter(NotificationRule.is_active == is_active)

        total = query.count()
        items = query.order_by(NotificationRule.created_at.desc()).offset(offset).limit(limit).all()
        return items, total

    @staticmethod
    def find_matching_rules(
        db: Session,
        tenant_id: UUID,
        event_type: str,
        project_id: Optional[UUID] = None,
    ) -> List[NotificationRule]:
        """
        Finds active rules matching the event.
        Includes project-specific rules and tenant-wide (project_id IS NULL) rules.
        """
        query = db.query(NotificationRule).filter(
            NotificationRule.tenant_id == tenant_id,
            NotificationRule.event_type == event_type,
            NotificationRule.is_active.is_(True),
        )
        if project_id:
            query = query.filter(
                or_(
                    NotificationRule.project_id == project_id,
                    NotificationRule.project_id.is_(None),
                )
            )
        else:
            query = query.filter(NotificationRule.project_id.is_(None))

        return query.all()

    @staticmethod
    def update(
        db: Session, rule: NotificationRule, update_dict: Dict[str, Any]
    ) -> NotificationRule:
        try:
            for k, v in update_dict.items():
                if hasattr(rule, k):
                    setattr(rule, k, v)
            db.commit()
            db.refresh(rule)
            return rule
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def delete(db: Session, rule: NotificationRule) -> None:
        try:
            db.delete(rule)
            db.commit()
        except Exception:
            db.rollback()
            raise
