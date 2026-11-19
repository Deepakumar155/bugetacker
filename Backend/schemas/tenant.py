import uuid

from pydantic import BaseModel, Field, ConfigDict


class TenantAdminCreate(BaseModel):
    username: str = Field(
        min_length=3,
        max_length=100
    )

    email: str = Field(
        min_length=5,
        max_length=255
    )

    password: str = Field(
        min_length=8,
        max_length=128
    )


class TenantCreate(BaseModel):
    tenant_name: str = Field(
        min_length=2,
        max_length=200
    )

    slug: str = Field(
        min_length=2,
        max_length=150,
        pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$"
    )

    domain: str | None = None

    industry: str | None = None

    max_employees: int | None = Field(
        default=None,
        ge=0
    )

    max_admins: int | None = Field(
        default=None,
        ge=0
    )

    admin: TenantAdminCreate


class TenantResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    tenant_name: str
    slug: str
    domain: str | None
    industry: str | None
    max_employees: int | None
    max_admins: int | None
    is_active: bool


class TenantAdminResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    username: str
    email: str
    tenant_id: uuid.UUID
    role_id: uuid.UUID
    is_active: bool


class TenantCreateResponse(BaseModel):
    message: str
    tenant: TenantResponse
    admin: TenantAdminResponse