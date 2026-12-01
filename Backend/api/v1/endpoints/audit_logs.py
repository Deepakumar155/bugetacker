from datetime import date
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import (
    get_current_tenant_id,
    require_any_permission,
    require_platform_admin,
)
from models.user import User
from schemas.audit_log import AuditLogListResponse, AuditLogStatsResponse
from services.audit_service import AuditService

router = APIRouter()


# ── Platform Admin (Superadmin) Audit Logs ───────────────────────────────────

@router.get(
    "/superadmin/audit-logs",
    response_model=AuditLogListResponse,
    summary="List platform and tenant audit logs (Platform Admin)",
    dependencies=[Depends(require_platform_admin)],
)
def list_platform_audit_logs(
    scope: Optional[str] = Query(default=None, pattern="^(platform|tenant)$"),
    tenant_id: Optional[UUID] = Query(default=None),
    user_id: Optional[UUID] = Query(default=None),
    category: Optional[str] = Query(default=None),
    severity: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    action: Optional[str] = Query(default=None),
    entity_type: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    date_from: Optional[date] = Query(default=None),
    date_to: Optional[date] = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    return AuditService.list_logs(
        db,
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
        page=page,
        limit=limit,
    )


@router.get(
    "/superadmin/audit-logs/stats",
    response_model=AuditLogStatsResponse,
    summary="Get audit log statistics (Platform Admin)",
    dependencies=[Depends(require_platform_admin)],
)
def get_platform_audit_log_stats(
    scope: Optional[str] = Query(default=None, pattern="^(platform|tenant)$"),
    tenant_id: Optional[UUID] = Query(default=None),
    db: Session = Depends(get_db),
):
    return AuditService.get_stats(db, scope=scope, tenant_id=tenant_id)


@router.get(
    "/superadmin/audit-logs/export",
    summary="Export platform/tenant audit logs as CSV (Platform Admin)",
    dependencies=[Depends(require_platform_admin)],
)
def export_platform_audit_logs(
    scope: Optional[str] = Query(default=None, pattern="^(platform|tenant)$"),
    tenant_id: Optional[UUID] = Query(default=None),
    user_id: Optional[UUID] = Query(default=None),
    category: Optional[str] = Query(default=None),
    severity: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    action: Optional[str] = Query(default=None),
    entity_type: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    date_from: Optional[date] = Query(default=None),
    date_to: Optional[date] = Query(default=None),
    db: Session = Depends(get_db),
):
    return AuditService.export_csv(
        db,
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
        filename="platform_audit_logs.csv",
    )


# ── Tenant Admin Audit Logs ──────────────────────────────────────────────────

@router.get(
    "/tenant/audit-logs",
    response_model=AuditLogListResponse,
    summary="List audit logs for the current tenant (Tenant Admin)",
)
def list_tenant_audit_logs(
    user_id: Optional[UUID] = Query(default=None),
    category: Optional[str] = Query(default=None),
    severity: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    action: Optional[str] = Query(default=None),
    entity_type: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    date_from: Optional[date] = Query(default=None),
    date_to: Optional[date] = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "audit_log:read")),
    db: Session = Depends(get_db),
):
    # Strictly enforce scope="tenant" and tenant_id from validated context
    return AuditService.list_logs(
        db,
        scope="tenant",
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
        page=page,
        limit=limit,
    )


@router.get(
    "/tenant/audit-logs/stats",
    response_model=AuditLogStatsResponse,
    summary="Get audit log statistics for the current tenant (Tenant Admin)",
)
def get_tenant_audit_log_stats(
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "audit_log:read")),
    db: Session = Depends(get_db),
):
    return AuditService.get_stats(db, scope="tenant", tenant_id=tenant_id)


@router.get(
    "/tenant/audit-logs/export",
    summary="Export current tenant audit logs as CSV (Tenant Admin)",
)
def export_tenant_audit_logs(
    user_id: Optional[UUID] = Query(default=None),
    category: Optional[str] = Query(default=None),
    severity: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    action: Optional[str] = Query(default=None),
    entity_type: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    date_from: Optional[date] = Query(default=None),
    date_to: Optional[date] = Query(default=None),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "audit_log:read")),
    db: Session = Depends(get_db),
):
    return AuditService.export_csv(
        db,
        scope="tenant",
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
        filename="tenant_audit_logs.csv",
    )
