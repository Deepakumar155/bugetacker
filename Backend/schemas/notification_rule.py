"""
Phase 7: Notification Rule Schemas
"""
from typing import Optional, List, Dict, Any
from uuid import UUID
from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field


class NotificationRuleBase(BaseModel):
    __test__ = False
    event_type: str = Field(..., min_length=3, max_length=50)
    project_id: Optional[UUID] = None
    target_role_id: Optional[UUID] = None
    target_channel: str = Field("EMAIL", max_length=20)
    is_active: bool = True
    template_config: Dict[str, Any] = Field(default_factory=dict)


class NotificationRuleCreate(NotificationRuleBase):
    __test__ = False
    pass


class NotificationRuleUpdate(BaseModel):
    __test__ = False
    event_type: Optional[str] = Field(None, min_length=3, max_length=50)
    project_id: Optional[UUID] = None
    target_role_id: Optional[UUID] = None
    target_channel: Optional[str] = Field(None, max_length=20)
    is_active: Optional[bool] = None
    template_config: Optional[Dict[str, Any]] = None


class NotificationRuleResponse(BaseModel):
    __test__ = False
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    tenant_id: UUID
    project_id: Optional[UUID] = None
    event_type: str
    target_role_id: Optional[UUID] = None
    target_channel: str
    is_active: bool
    template_config: Dict[str, Any]
    created_at: datetime
    updated_at: datetime


class PaginatedNotificationRulesResponse(BaseModel):
    __test__ = False
    total: int
    limit: int
    offset: int
    items: List[NotificationRuleResponse]


class NotificationDispatchEvent(BaseModel):
    __test__ = False
    event_type: str
    tenant_id: UUID
    project_id: Optional[UUID] = None
    subject: str
    body: str
    metadata: Dict[str, Any] = Field(default_factory=dict)
