from typing import Optional, List, Dict, Any
from uuid import UUID
from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field


class PermissionItem(BaseModel):
    key: str
    label: str
    description: str


class PermissionGroup(BaseModel):
    category: str
    description: str
    permissions: List[PermissionItem]


class RoleBase(BaseModel):
    role_name: str = Field(..., min_length=1, max_length=100)
    description: Optional[str] = Field(None, max_length=255)
    permissions: Dict[str, bool] = Field(default_factory=dict)
    is_active: bool = True


class RoleCreate(RoleBase):
    pass


class RoleUpdate(BaseModel):
    role_name: Optional[str] = Field(None, min_length=1, max_length=100)
    description: Optional[str] = Field(None, max_length=255)
    permissions: Optional[Dict[str, bool]] = None
    is_active: Optional[bool] = None


class RoleResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    tenant_id: Optional[UUID] = None
    role_name: str
    description: Optional[str] = None
    permissions: Dict[str, bool] = Field(default_factory=dict)
    is_active: bool
    is_system: bool = False
    users_count: int = 0
    created_at: datetime
    updated_at: datetime


class UserRoleUpdate(BaseModel):
    role_id: UUID
