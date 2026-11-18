
from uuid import UUID
from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, EmailStr


# Fields required when creating a tenant
class TenantCreate(BaseModel):

    company_name: str = Field(..., min_length=2, max_length=150)
    slug: str = Field(..., min_length=2, max_length=100)

    domain: str | None = None
    industry: str | None = None

    max_employees: int = Field(default=50, gt=0)
    max_admins: int = Field(default=5, gt=0)


# Fields required when updating a tenant
class TenantUpdate(BaseModel):

    company_name: str | None = Field(default=None, max_length=150)
    domain: str | None = None
    industry: str | None = None

    max_employees: int | None = Field(default=None, gt=0)
    max_admins: int | None = Field(default=None, gt=0)


# Tenant response
class TenantResponse(BaseModel):

    id: UUID
    company_name: str
    slug: str
    domain: str | None
    industry: str | None

    max_employees: int
    max_admins: int

    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)

# Initial Tenant Admin details
class TenantAdminCreate(BaseModel):

    first_name: str = Field(..., min_length=2, max_length=100)
    last_name: str | None = Field(default=None, max_length=100)

    username: str = Field(..., min_length=3, max_length=100)
    email: EmailStr

    phone_number: str | None = None

    password: str = Field(..., min_length=8, max_length=128)


# Complete Tenant creation request
class TenantWithAdminCreate(BaseModel):

    tenant: TenantCreate
    admin: TenantAdminCreate
