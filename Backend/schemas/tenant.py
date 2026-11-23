import uuid
from datetime import datetime
from typing import Optional, List, Any
from pydantic import BaseModel, EmailStr, Field, ConfigDict, model_validator


class TenantAdminCreate(BaseModel):
    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    email: EmailStr = Field(min_length=5, max_length=255)
    password: str = Field(min_length=8, max_length=128)


class TenantCreate(BaseModel):
    # Support both "tenant_name" and "name"
    tenant_name: Optional[str] = None
    name: Optional[str] = None

    slug: str = Field(
        min_length=2,
        max_length=150,
        pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$"
    )

    domain: Optional[str] = None
    industry: Optional[str] = None
    email: Optional[EmailStr] = None
    plan_id: Optional[uuid.UUID | str] = None

    max_employees: Optional[int] = Field(default=None, ge=0)
    max_admins: Optional[int] = Field(default=None, ge=0)

    # Legacy nested admin object
    admin: Optional[TenantAdminCreate] = None

    # Flat admin fields from frontend form
    admin_first_name: Optional[str] = None
    admin_last_name: Optional[str] = None
    admin_email: Optional[EmailStr] = None
    admin_phone: Optional[str] = None
    temporary_password: Optional[str] = None
    require_password_reset: bool = True

    @model_validator(mode="before")
    @classmethod
    def populate_fields(cls, values: Any) -> Any:
        if isinstance(values, dict):
            # Map name -> tenant_name if needed
            if "name" in values and values["name"] and not values.get("tenant_name"):
                values["tenant_name"] = values["name"]
            elif "tenant_name" in values and values["tenant_name"] and not values.get("name"):
                values["name"] = values["tenant_name"]

            # If admin is not provided, build it from flat fields
            if not values.get("admin") and values.get("admin_email"):
                values["admin"] = {
                    "first_name": values.get("admin_first_name") or "Admin",
                    "last_name": values.get("admin_last_name") or "User",
                    "email": values.get("admin_email"),
                    "password": values.get("temporary_password") or "Admin@123",
                }
            elif values.get("admin") and not values.get("admin_email"):
                admin_obj = values["admin"]
                if isinstance(admin_obj, dict):
                    values["admin_first_name"] = admin_obj.get("first_name")
                    values["admin_last_name"] = admin_obj.get("last_name")
                    values["admin_email"] = admin_obj.get("email")
                    values["temporary_password"] = admin_obj.get("password")
        return values


class TenantUpdate(BaseModel):
    name: Optional[str] = None
    admin_email: Optional[EmailStr] = None
    admin_phone: Optional[str] = None
    industry: Optional[str] = None
    domain: Optional[str] = None
    plan_id: Optional[uuid.UUID | str] = None
    max_employees: Optional[int] = Field(default=None, ge=0)
    max_admins: Optional[int] = Field(default=None, ge=0)
    is_active: Optional[bool] = None


class TenantStatusUpdate(BaseModel):
    is_active: bool


class TenantAdminPasswordReset(BaseModel):
    temporary_password: str = Field(min_length=8, max_length=128)
    require_password_reset: bool = True


class TenantResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    tenant_name: str
    slug: str
    domain: Optional[str] = None
    industry: Optional[str] = None
    email: Optional[str] = None
    plan_id: Optional[uuid.UUID] = None
    max_employees: Optional[int] = None
    max_admins: Optional[int] = None
    is_active: bool


class TenantAdminResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    first_name: str
    last_name: str
    email: str
    tenant_id: uuid.UUID
    role_id: uuid.UUID
    is_active: bool


class TenantCreateResponse(BaseModel):
    message: str
    tenant: TenantResponse
    admin: TenantAdminResponse


class TenantListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    slug: str
    domain: Optional[str] = None
    industry: Optional[str] = None
    email: Optional[str] = None
    plan_id: Optional[str] = None
    plan_name: str = "-"
    plan: Optional[dict] = None
    users_count: int = 0
    current_users: int = 0
    max_users: int = 0
    max_employees: int = 0
    admin_email: str = "-"
    admin_phone: Optional[str] = None
    max_admins: Optional[int] = None
    is_active: bool = True
    status: str = "active"
    created_at: datetime


class TenantListResult(BaseModel):
    items: List[TenantListItem]
    total: int


class TenantStatsPlan(BaseModel):
    name: str
    plan_name: str
    count: int


class TenantStatsResponse(BaseModel):
    total_tenants: int
    active_tenants: int
    inactive_tenants: int
    total_users: int
    tenants_by_plan: List[TenantStatsPlan]
