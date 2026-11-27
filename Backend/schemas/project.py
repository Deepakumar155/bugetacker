import uuid
from datetime import datetime, date
from decimal import Decimal
from typing import Optional, List, Any, Dict
from pydantic import BaseModel, Field, computed_field


class MasterDataOptionItem(BaseModel):
    id: uuid.UUID
    name: str
    is_active: bool = True

    model_config = {"from_attributes": True}


class UserOptionItem(BaseModel):
    id: uuid.UUID
    name: str
    email: str
    role: Optional[str] = None
    permissions: Dict[str, Any] = Field(default_factory=dict)

    model_config = {"from_attributes": True}


class ProjectTeamItem(BaseModel):
    id: uuid.UUID
    team_id: uuid.UUID
    team_name: str
    description: Optional[str] = None
    members_count: int = 0
    assigned_date: datetime

    model_config = {"from_attributes": True}


class ProjectMetaOptionsResponse(BaseModel):
    methodologies: List[MasterDataOptionItem]
    types: List[MasterDataOptionItem]
    statuses: List[MasterDataOptionItem]
    priorities: List[MasterDataOptionItem]
    users: List[UserOptionItem]
    teams: List[MasterDataOptionItem] = Field(default_factory=list)
    billing_types: List[str] = ["Fixed Price", "Time & Material", "Non-Billable", "Retainer"]
    health_statuses: List[str] = ["On Track", "Needs Attention", "At Risk", "Delayed"]


class ProjectCreate(BaseModel):
    # Form fields matching user specification & screenshot
    project_code: Optional[str] = Field(None, max_length=50)
    project_name: Optional[str] = Field(None, max_length=200)
    name: Optional[str] = Field(None, max_length=255)
    key: Optional[str] = Field(None, max_length=100)
    slug: Optional[str] = Field(None, max_length=100)
    
    description: Optional[str] = None
    methodology_id: Optional[uuid.UUID] = None
    project_type_id: Optional[uuid.UUID] = None
    status_id: Optional[uuid.UUID] = None
    priority_id: Optional[uuid.UUID] = None
    health_status: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    project_owner_id: Optional[uuid.UUID] = None
    team_member_ids: Optional[List[uuid.UUID]] = Field(default_factory=list)
    team_ids: Optional[List[uuid.UUID]] = Field(default_factory=list)
    budget: Optional[Decimal] = None
    billing_type: Optional[str] = None
    
    status: Optional[str] = "active"
    settings: Optional[dict] = Field(default_factory=dict)


class ProjectUpdate(BaseModel):
    project_code: Optional[str] = None
    project_name: Optional[str] = None
    name: Optional[str] = None
    description: Optional[str] = None
    methodology_id: Optional[uuid.UUID] = None
    project_type_id: Optional[uuid.UUID] = None
    status_id: Optional[uuid.UUID] = None
    priority_id: Optional[uuid.UUID] = None
    health_status: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    project_owner_id: Optional[uuid.UUID] = None
    team_member_ids: Optional[List[uuid.UUID]] = None
    team_ids: Optional[List[uuid.UUID]] = None
    budget: Optional[Decimal] = None
    billing_type: Optional[str] = None
    status: Optional[str] = None
    is_active: Optional[bool] = None
    settings: Optional[dict] = None


class ProjectResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    project_code: Optional[str] = None
    project_name: Optional[str] = None
    name: str
    slug: str
    description: Optional[str] = None
    
    methodology_id: Optional[uuid.UUID] = None
    methodology_name: Optional[str] = None
    project_type_id: Optional[uuid.UUID] = None
    project_type_name: Optional[str] = None
    status_id: Optional[uuid.UUID] = None
    status_name: Optional[str] = None
    priority_id: Optional[uuid.UUID] = None
    priority_name: Optional[str] = None
    project_owner_id: Optional[uuid.UUID] = None
    project_owner_name: Optional[str] = None
    
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    budget: Optional[Decimal] = None
    billing_type: Optional[str] = None
    health_status: Optional[str] = None

    is_active: bool
    created_by: Optional[uuid.UUID] = None
    created_at: datetime
    updated_at: datetime
    members_count: int = 0
    teams_count: int = 0
    bugs_count: int = 0
    test_cases_count: int = 0
    team_member_ids: List[uuid.UUID] = Field(default_factory=list)
    teams: List[ProjectTeamItem] = Field(default_factory=list)

    @computed_field
    @property
    def key(self) -> str:
        return self.project_code or self.slug

    @computed_field
    @property
    def status(self) -> str:
        return self.status_name or ("active" if self.is_active else "archived")

    model_config = {"from_attributes": True}


class PaginatedProjectsResponse(BaseModel):
    items: List[ProjectResponse]
    total: int
    page: int
    limit: int


# ============================================================================
# Sprints, Milestones, Modules Schemas
# ============================================================================

class SprintCreate(BaseModel):
    sprint_name: str = Field(..., max_length=200)
    goal: Optional[str] = None
    start_date: date
    end_date: date
    status_id: Optional[uuid.UUID] = None


class SprintUpdate(BaseModel):
    sprint_name: Optional[str] = Field(None, min_length=1, max_length=200)
    goal: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    status_id: Optional[uuid.UUID] = None


class SprintResponse(BaseModel):
    id: uuid.UUID
    project_id: uuid.UUID
    sprint_name: str
    goal: Optional[str] = None
    start_date: date
    end_date: date
    status_id: uuid.UUID
    status_name: Optional[str] = None
    created_by: uuid.UUID
    created_by_name: Optional[str] = None
    issues_count: int = 0
    modules_count: int = 0
    created_at: datetime

    model_config = {"from_attributes": True}


class MilestoneCreate(BaseModel):
    milestone_name: str = Field(..., max_length=200)
    description: Optional[str] = None
    planned_start_date: date
    planned_end_date: date
    status_id: Optional[uuid.UUID] = None


class MilestoneResponse(BaseModel):
    id: uuid.UUID
    project_id: uuid.UUID
    milestone_name: str
    description: Optional[str] = None
    planned_start_date: date
    planned_end_date: date
    actual_completion_date: Optional[date] = None
    status_id: uuid.UUID
    status_name: Optional[str] = None
    created_by: uuid.UUID
    created_by_name: Optional[str] = None
    issues_count: int = 0
    modules_count: int = 0
    created_at: datetime

    model_config = {"from_attributes": True}


class ProjectModuleCreate(BaseModel):
    module_code: Optional[str] = Field(None, max_length=50)
    module_name: str = Field(..., max_length=200)
    description: Optional[str] = None
    sprint_id: Optional[uuid.UUID] = None
    milestone_id: Optional[uuid.UUID] = None
    status_id: Optional[uuid.UUID] = None
    module_lead_id: Optional[uuid.UUID] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None


class ProjectModuleUpdate(BaseModel):
    module_code: Optional[str] = Field(None, max_length=50)
    module_name: Optional[str] = Field(None, min_length=1, max_length=200)
    description: Optional[str] = None
    status_id: Optional[uuid.UUID] = None
    module_lead_id: Optional[uuid.UUID] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None


class ProjectModuleResponse(BaseModel):
    id: uuid.UUID
    project_id: uuid.UUID
    sprint_id: Optional[uuid.UUID] = None
    sprint_name: Optional[str] = None
    milestone_id: Optional[uuid.UUID] = None
    milestone_name: Optional[str] = None
    module_code: Optional[str] = None
    module_name: str
    description: Optional[str] = None
    status_id: uuid.UUID
    status_name: Optional[str] = None
    module_lead_id: Optional[uuid.UUID] = None
    module_lead_name: Optional[str] = None
    created_by: uuid.UUID
    created_at: datetime

    model_config = {"from_attributes": True}
