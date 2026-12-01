import json
import logging
import math
import uuid
from datetime import date, datetime, time, timezone
from decimal import Decimal
from typing import Any, Dict, List, Optional, Tuple

from fastapi import Response
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from core.csv_utils import build_csv_response
from middleware.audit_context import get_audit_request_context
from models.audit_log import AuditLog
from models.tenant import Tenant
from models.user import User
from schemas.audit_log import (
    AuditLogCategoryCount,
    AuditLogItem,
    AuditLogListResponse,
    AuditLogStatsResponse,
)

logger = logging.getLogger(__name__)

SENSITIVE_KEY_FRAGMENTS = (
    "password",
    "token",
    "secret",
    "api_key",
    "apikey",
    "authorization",
    "hash",
)


def _is_sensitive_key(key: str) -> bool:
    lowered = key.lower()
    return any(fragment in lowered for fragment in SENSITIVE_KEY_FRAGMENTS)


def sanitize_value(obj: Any) -> Any:
    """Recursively redact sensitive keys and coerce non-JSON primitives."""
    if obj is None or isinstance(obj, (bool, int, float, str)):
        return obj
    if isinstance(obj, (uuid.UUID,)):
        return str(obj)
    if isinstance(obj, (datetime, date)):
        return obj.isoformat()
    if isinstance(obj, Decimal):
        return float(obj)
    if isinstance(obj, dict):
        cleaned: Dict[str, Any] = {}
        for k, v in obj.items():
            key_str = str(k)
            if _is_sensitive_key(key_str):
                cleaned[key_str] = "[REDACTED]"
            else:
                cleaned[key_str] = sanitize_value(v)
        return cleaned
    if isinstance(obj, (list, tuple, set)):
        return [sanitize_value(item) for item in obj]
    return str(obj)


def compute_diff(
    old_data: Optional[Dict[str, Any]],
    new_data: Optional[Dict[str, Any]],
) -> Tuple[Optional[Dict[str, Any]], Optional[Dict[str, Any]]]:
    """Return sanitized (old_changed, new_changed) dicts containing only modified keys."""
    if not old_data and not new_data:
        return None, None
    old_clean = sanitize_value(old_data or {})
    new_clean = sanitize_value(new_data or {})

    old_diff: Dict[str, Any] = {}
    new_diff: Dict[str, Any] = {}
    all_keys = set(old_clean.keys()) | set(new_clean.keys())
    for key in sorted(all_keys):
        old_val = old_clean.get(key)
        new_val = new_clean.get(key)
        if old_val != new_val:
            old_diff[key] = old_val
            new_diff[key] = new_val

    if not old_diff and not new_diff:
        return None, None
    return old_diff, new_diff


def _apply_filters(
    query,
    *,
    scope: Optional[str] = None,
    tenant_id: Optional[uuid.UUID] = None,
    user_id: Optional[uuid.UUID] = None,
    category: Optional[str] = None,
    severity: Optional[str] = None,
    status: Optional[str] = None,
    action: Optional[str] = None,
    entity_type: Optional[str] = None,
    search: Optional[str] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
):
    if scope:
        query = query.filter(AuditLog.scope == scope)
    if tenant_id:
        query = query.filter(AuditLog.tenant_id == tenant_id)
    if user_id:
        query = query.filter(AuditLog.user_id == user_id)
    if category:
        query = query.filter(AuditLog.category == category)
    if severity:
        query = query.filter(AuditLog.severity == severity)
    if status:
        query = query.filter(AuditLog.status == status)
    if action:
        query = query.filter(AuditLog.action.ilike(f"%{action.strip()}%"))
    if entity_type:
        query = query.filter(AuditLog.entity_type == entity_type)
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                AuditLog.username.ilike(pattern),
                AuditLog.action.ilike(pattern),
                AuditLog.summary.ilike(pattern),
                AuditLog.entity_name.ilike(pattern),
                AuditLog.ip_address.ilike(pattern),
            )
        )
    if date_from:
        start_dt = datetime.combine(date_from, time.min, tzinfo=timezone.utc)
        query = query.filter(AuditLog.created_at >= start_dt)
    if date_to:
        end_dt = datetime.combine(date_to, time.max, tzinfo=timezone.utc)
        query = query.filter(AuditLog.created_at <= end_dt)
    return query


class AuditService:
    """Domain audit logging service for Platform Admin and Tenant Admin visibility."""

    @staticmethod
    def log(
        db: Session,
        *,
        action: str,
        scope: str,
        category: str = "general",
        user: Optional[User] = None,
        tenant_id: Optional[uuid.UUID] = None,
        username: Optional[str] = None,
        role: Optional[str] = None,
        actor_type: Optional[str] = None,
        severity: str = "info",
        status: str = "success",
        entity_type: Optional[str] = None,
        entity_id: Optional[Any] = None,
        entity_name: Optional[str] = None,
        summary: Optional[str] = None,
        old_values: Optional[Dict[str, Any]] = None,
        new_values: Optional[Dict[str, Any]] = None,
        status_code: Optional[int] = None,
        commit: bool = False,
    ) -> Optional[AuditLog]:
        try:
            ctx = get_audit_request_context()
            resolved_user_id = user.id if user else None
            resolved_username = username or (user.email if user else None)
            resolved_role = role
            if not resolved_role and user is not None:
                if user.role and user.role.role_name:
                    resolved_role = user.role.role_name
                elif user.is_platform_admin:
                    resolved_role = "platform_admin"

            resolved_actor_type = actor_type
            if not resolved_actor_type:
                if user is not None:
                    resolved_actor_type = "platform_admin" if user.is_platform_admin else "tenant_user"
                else:
                    resolved_actor_type = "system"

            resolved_tenant_id = tenant_id if tenant_id is not None else (user.tenant_id if user else None)

            entry = AuditLog(
                scope=scope,
                actor_type=resolved_actor_type,
                user_id=resolved_user_id,
                tenant_id=resolved_tenant_id,
                username=resolved_username[:100] if resolved_username else None,
                role=resolved_role[:100] if resolved_role else None,
                category=category,
                action=action,
                severity=severity,
                status=status,
                entity_type=entity_type,
                entity_id=str(entity_id) if entity_id is not None else None,
                entity_name=str(entity_name)[:255] if entity_name is not None else None,
                summary=summary,
                old_values=sanitize_value(old_values) if old_values is not None else None,
                new_values=sanitize_value(new_values) if new_values is not None else None,
                method=ctx.get("method"),
                endpoint=ctx.get("endpoint"),
                ip_address=ctx.get("ip_address"),
                user_agent=ctx.get("user_agent"),
                status_code=status_code,
                request_id=ctx.get("request_id"),
            )
            db.add(entry)
            if commit:
                db.commit()
                db.refresh(entry)
            else:
                db.flush()
            return entry
        except Exception:
            logger.exception("Failed to write audit log for action=%s", action)
            if commit:
                try:
                    db.rollback()
                except Exception:
                    pass
            return None

    @staticmethod
    def list_logs(
        db: Session,
        *,
        scope: Optional[str] = None,
        tenant_id: Optional[uuid.UUID] = None,
        user_id: Optional[uuid.UUID] = None,
        category: Optional[str] = None,
        severity: Optional[str] = None,
        status: Optional[str] = None,
        action: Optional[str] = None,
        entity_type: Optional[str] = None,
        search: Optional[str] = None,
        date_from: Optional[date] = None,
        date_to: Optional[date] = None,
        page: int = 1,
        limit: int = 20,
    ) -> AuditLogListResponse:
        base_query = db.query(AuditLog, Tenant.tenant_name).outerjoin(
            Tenant, AuditLog.tenant_id == Tenant.id
        )
        filtered = _apply_filters(
            base_query,
            scope=scope,
            tenant_id=tenant_id,
            user_id=user_id,
            category=category,
            severity=severity,
            status=status,
            action=action,
            entity_type=entity_type,
            search=search,
            date_from=date_from,
            date_to=date_to,
        )

        total = filtered.count()
        total_pages = max(1, math.ceil(total / limit)) if total else 1
        offset = (page - 1) * limit

        rows = (
            filtered.order_by(AuditLog.created_at.desc())
            .offset(offset)
            .limit(limit)
            .all()
        )

        items: List[AuditLogItem] = []
        for log_row, t_name in rows:
            item = AuditLogItem.model_validate(log_row)
            item.tenant_name = t_name
            items.append(item)

        return AuditLogListResponse(
            items=items,
            total=total,
            page=page,
            limit=limit,
            total_pages=total_pages,
        )

    @staticmethod
    def get_stats(
        db: Session,
        *,
        scope: Optional[str] = None,
        tenant_id: Optional[uuid.UUID] = None,
    ) -> AuditLogStatsResponse:
        base = db.query(AuditLog)
        if scope:
            base = base.filter(AuditLog.scope == scope)
        if tenant_id:
            base = base.filter(AuditLog.tenant_id == tenant_id)

        total_events = base.count()

        today_start = datetime.combine(datetime.now(timezone.utc).date(), time.min, tzinfo=timezone.utc)
        today_events = base.filter(AuditLog.created_at >= today_start).count()
        critical_events = base.filter(AuditLog.severity == "critical").count()
        failed_events = base.filter(AuditLog.status == "failure").count()

        category_rows = (
            base.with_entities(AuditLog.category, func.count(AuditLog.id))
            .group_by(AuditLog.category)
            .order_by(func.count(AuditLog.id).desc())
            .all()
        )
        by_category = [
            AuditLogCategoryCount(category=cat or "general", count=cnt)
            for cat, cnt in category_rows
        ]

        return AuditLogStatsResponse(
            total_events=total_events,
            today_events=today_events,
            critical_events=critical_events,
            failed_events=failed_events,
            by_category=by_category,
        )

    @staticmethod
    def export_csv(
        db: Session,
        *,
        scope: Optional[str] = None,
        tenant_id: Optional[uuid.UUID] = None,
        user_id: Optional[uuid.UUID] = None,
        category: Optional[str] = None,
        severity: Optional[str] = None,
        status: Optional[str] = None,
        action: Optional[str] = None,
        entity_type: Optional[str] = None,
        search: Optional[str] = None,
        date_from: Optional[date] = None,
        date_to: Optional[date] = None,
        filename: str = "audit_logs.csv",
    ) -> Response:
        base_query = db.query(AuditLog, Tenant.tenant_name).outerjoin(
            Tenant, AuditLog.tenant_id == Tenant.id
        )
        filtered = _apply_filters(
            base_query,
            scope=scope,
            tenant_id=tenant_id,
            user_id=user_id,
            category=category,
            severity=severity,
            status=status,
            action=action,
            entity_type=entity_type,
            search=search,
            date_from=date_from,
            date_to=date_to,
        )
        rows = filtered.order_by(AuditLog.created_at.desc()).limit(5000).all()

        headers = [
            "Timestamp (UTC)",
            "Scope",
            "Tenant",
            "Actor",
            "Role",
            "Category",
            "Action",
            "Severity",
            "Status",
            "Entity Type",
            "Entity Name",
            "Summary",
            "IP Address",
            "Old Values",
            "New Values",
        ]
        csv_rows = [
            [
                log.created_at.isoformat() if log.created_at else "",
                log.scope,
                t_name or "",
                log.username or "",
                log.role or "",
                log.category,
                log.action,
                log.severity,
                log.status,
                log.entity_type or "",
                log.entity_name or "",
                log.summary or "",
                log.ip_address or "",
                json.dumps(log.old_values) if log.old_values is not None else "",
                json.dumps(log.new_values) if log.new_values is not None else "",
            ]
            for log, t_name in rows
        ]
        return build_csv_response(headers, csv_rows, filename)
