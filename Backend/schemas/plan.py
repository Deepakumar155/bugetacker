import uuid
from datetime import datetime
from decimal import Decimal
from typing import Optional, List
from pydantic import BaseModel, Field, ConfigDict


class PlanBase(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    code: str = Field(min_length=2, max_length=50)
    description: Optional[str] = None
    price_per_employee: Decimal = Field(default=Decimal("0.00"), ge=0)
    base_price_monthly: Decimal = Field(default=Decimal("0.00"), ge=0)
    base_price_yearly: Decimal = Field(default=Decimal("0.00"), ge=0)
    max_employees: int = Field(default=10, ge=1)
    max_admins: int = Field(default=1, ge=1)
    trial_days: int = Field(default=0, ge=0)
    display_order: int = Field(default=1, ge=0)
    is_popular: bool = False
    is_custom: bool = False
    modules: List[str] = Field(default_factory=list)


class PlanCreate(PlanBase):
    pass


class PlanUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    price_per_employee: Optional[Decimal] = None
    base_price_monthly: Optional[Decimal] = None
    base_price_yearly: Optional[Decimal] = None
    max_employees: Optional[int] = None
    max_admins: Optional[int] = None
    trial_days: Optional[int] = None
    display_order: Optional[int] = None
    is_popular: Optional[bool] = None
    is_custom: Optional[bool] = None
    is_active: Optional[bool] = None
    modules: Optional[List[str]] = None


class PlanStatusUpdate(BaseModel):
    is_active: bool


class PlanResponse(PlanBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    is_active: bool
    tenants_count: int = 0
    created_at: datetime
    updated_at: datetime
