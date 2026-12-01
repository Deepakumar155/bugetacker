from datetime import datetime
from typing import Any, Dict, List, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class AuditLogItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    scope: str
    actor_type: str
    user_id: Optional[UUID] = None
    tenant_id: Optional[UUID] = None
    tenant_name: Optional[str] = None
    username: Optional[str] = None
    role: Optional[str] = None
    category: str
    action: str
    severity: str
    status: str
    entity_type: Optional[str] = None
    entity_id: Optional[str] = None
    entity_name: Optional[str] = None
    summary: Optional[str] = None
    old_values: Optional[Dict[str, Any]] = None
    new_values: Optional[Dict[str, Any]] = None
    method: Optional[str] = None
    endpoint: Optional[str] = None
    ip_address: Optional[str] = None
    user_agent: Optional[str] = None
    status_code: Optional[int] = None
    request_id: Optional[str] = None
    created_at: datetime


class AuditLogListResponse(BaseModel):
    items: List[AuditLogItem]
    total: int
    page: int
    limit: int
    total_pages: int


class AuditLogCategoryCount(BaseModel):
    category: str
    count: int


class AuditLogStatsResponse(BaseModel):
    total_events: int
    today_events: int
    critical_events: int
    failed_events: int
    by_category: List[AuditLogCategoryCount]
