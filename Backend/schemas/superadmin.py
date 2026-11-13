from pydantic import BaseModel, EmailStr


class SuperAdminLogin(BaseModel):

    email: EmailStr

    password: str


class SuperAdminResponse(BaseModel):

    id: int

    name: str

    email: EmailStr

    is_active: bool

    model_config = {
        "from_attributes": True
    }