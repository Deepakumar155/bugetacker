
import uuid
from typing import Annotated

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    StringConstraints,
)


# =========================================
# Reusable Validation
# =========================================

Username = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=3,
        max_length=100,
        to_lower=True,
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


# =========================================
# Common User Fields
# =========================================

class UserBase(BaseModel):

    username: Username

    email: EmailStr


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
# =========================================

class UserResponse(UserBase):

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID

    tenant_id: uuid.UUID | None

    role_id: uuid.UUID

    is_active: bool

    is_platform_admin: bool

    is_email_verified: bool


# =========================================
# Login Request
# =========================================

class UserLogin(BaseModel):

    email: EmailStr

    password: str


# =========================================
# Login Response
# =========================================

class UserLoginResponse(BaseModel):

    access_token: str

    token_type: str = "bearer"

    user: UserResponse
