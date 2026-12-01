import uuid
from datetime import datetime
from typing import Annotated

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    StringConstraints,
    field_validator,
)


# =========================================
# Reusable Validation
# =========================================
FirstName = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=100,
    ),
]

LastName = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=100,
    ),
]

Password = Annotated[
    str,
    Field(
        min_length=8,
        max_length=128,
        description="Password must contain uppercase, lowercase, digit and special character",
    ),
]

PhoneNumber = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=10,
        max_length=20,
    ),
]


# =========================================
# Common User Fields
# =========================================

class UserBase(BaseModel):

    first_name: FirstName
    last_name: LastName
    email: EmailStr
    phone_number: PhoneNumber | None = None


# =========================================
# User Create
# Normal User + Platform Admin
# =========================================

class UserCreate(UserBase):

    password: Password

    role_id: uuid.UUID

    tenant_id: uuid.UUID | None = None

    is_platform_admin: bool = False


# =========================================
# User Response
# Output model (does not enforce input min_length constraints)
# =========================================

class UserResponse(BaseModel):

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID

    first_name: str = ""

    last_name: str = ""

    email: EmailStr

    phone_number: str | None = None

    tenant_id: uuid.UUID | None = None

    tenant_name: str | None = None

    tenant_slug: str | None = None

    role_id: uuid.UUID

    role: str | None = None

    permissions: dict[str, bool] = Field(default_factory=dict)

    is_active: bool

    is_platform_admin: bool

    is_email_verified: bool

    must_change_password: bool = False

    must_reset_password: bool = False

    is_demo: bool = False

    demo_expires_at: datetime | None = None

    @field_validator("role", mode="before")
    @classmethod
    def _coerce_role_name(cls, v):
        if v is not None and not isinstance(v, str) and hasattr(v, "role_name"):
            return v.role_name
        return v


# =========================================
# Login Request
# =========================================

class UserLogin(BaseModel):

    email: EmailStr

    password: str


class ChangePasswordRequest(BaseModel):

    current_password: str = Field(..., min_length=1)

    new_password: Password


# =========================================
# Login Response
# =========================================

class UserLoginResponse(BaseModel):

    access_token: str

    token_type: str = "bearer"

    user: UserResponse

    is_platform_admin: bool = False

    tenant_slug: str | None = None

    must_reset_password: bool = False
