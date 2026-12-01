import uuid
from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


DurationUnit = Literal["minutes", "hours", "days"]
DemoStatus = Literal["active", "expired", "inactive"]


def validate_password_complexity(pwd: str) -> str:
    if (
        not any(c.isupper() for c in pwd)
        or not any(c.islower() for c in pwd)
        or not any(c.isdigit() for c in pwd)
        or not any(not c.isalnum() for c in pwd)
    ):
        raise ValueError("Password must contain uppercase, lowercase, digit and special character")
    return pwd


class DemoUserCreate(BaseModel):
    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    email: EmailStr = Field(min_length=5, max_length=255)
    password: str = Field(min_length=8, max_length=128)
    tenant_id: uuid.UUID
    role_id: uuid.UUID
    duration_value: Optional[int] = Field(default=24, ge=1, le=525600)
    duration_unit: DurationUnit = "hours"
    expires_at: Optional[datetime] = None
    must_change_password: bool = False
    notes: Optional[str] = Field(default=None, max_length=500)

    @field_validator("password")
    @classmethod
    def check_password(cls, v: str) -> str:
        return validate_password_complexity(v)


class DemoUserUpdate(BaseModel):
    first_name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    last_name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    role_id: Optional[uuid.UUID] = None
    duration_value: Optional[int] = Field(default=None, ge=1, le=525600)
    duration_unit: DurationUnit = "hours"
    expires_at: Optional[datetime] = None
    is_active: Optional[bool] = None
    must_change_password: Optional[bool] = None
    notes: Optional[str] = Field(default=None, max_length=500)


class DemoUserExtend(BaseModel):
    duration_value: int = Field(ge=1, le=525600)
    duration_unit: DurationUnit = "hours"
    from_now: bool = True
    reactivate: bool = True


class DemoUserStatusUpdate(BaseModel):
    is_active: bool


class DemoUserPasswordReset(BaseModel):
    password: str = Field(min_length=8, max_length=128)
    require_password_reset: bool = False

    @field_validator("password")
    @classmethod
    def check_password(cls, v: str) -> str:
        return validate_password_complexity(v)


class TenantRoleOption(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    role_name: str
    description: Optional[str] = None


class DemoUserItem(BaseModel):
    id: uuid.UUID
    first_name: str
    last_name: str
    name: str
    email: str
    tenant_id: uuid.UUID
    tenant_name: str
    tenant_slug: str
    role_id: uuid.UUID
    role_name: str
    is_active: bool
    is_demo: bool = True
    status: DemoStatus
    demo_expires_at: Optional[datetime] = None
    remaining_seconds: Optional[int] = None
    must_change_password: bool = False
    notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class DemoUserListResult(BaseModel):
    items: List[DemoUserItem]
    total: int


class DemoUserStatsResponse(BaseModel):
    total_demo_users: int
    active_demo_users: int
    expired_demo_users: int
    inactive_demo_users: int
