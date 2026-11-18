
from pydantic import BaseModel, EmailStr, Field


class SuperAdminLogin(BaseModel):

    email: EmailStr
    password: str = Field(..., min_length=1)


class SuperAdminLoginResponse(BaseModel):

    access_token: str
    token_type: str = "bearer"
    username: str
    role: str = "SuperAdmin"

class SuperAdminMeResponse(BaseModel):
    id: str
    name: str
    email: EmailStr
    role: str = "super_admin"