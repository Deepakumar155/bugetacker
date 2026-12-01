from enum import Enum
from typing import Optional, List, Dict, Any
from uuid import UUID
from datetime import date, datetime
from decimal import Decimal
from pydantic import BaseModel, ConfigDict, Field, model_validator


class IssueCategory(str, Enum):
    ISSUE = "ISSUE"
    BUG = "BUG"


# ==========================================
# Issue Comment Schemas
# ==========================================

class IssueCommentBase(BaseModel):
    comment_body: str = Field(..., min_length=1)
    is_internal: bool = False


class IssueCommentCreate(IssueCommentBase):
    pass


class IssueCommentUpdate(BaseModel):
    comment_body: str = Field(..., min_length=1)


class IssueCommentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    tenant_id: UUID
    issue_id: UUID
    user_id: UUID
    comment_body: str
    is_internal: bool
    is_edited: bool
    is_deleted: bool
    created_at: datetime
    updated_at: datetime

    # Display / Resolved Fields
    issue_type_name: Optional[str] = None
    priority_name: Optional[str] = None
    severity_name: Optional[str] = None
    status_name: Optional[str] = None
    status_color: Optional[str] = None
    reporter_name: Optional[str] = None
    assignee_name: Optional[str] = None
    sprint_name: Optional[str] = None
    milestone_name: Optional[str] = None
    module_name: Optional[str] = None
    content: Optional[str] = None
    author_name: Optional[str] = None
    sla_status: Optional[str] = None
    sla_target_hours: Optional[float] = None
    sla_due_at: Optional[datetime] = None
    sla_remaining_hours: Optional[float] = None
    sla_escalated_at: Optional[str] = None
    sla_escalated_to: Optional[str] = None


# ==========================================
# Issue History Schemas
# ==========================================

class IssueHistoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    tenant_id: UUID
    issue_id: UUID
    changed_by_user_id: UUID
    field_name: str
    old_value: Optional[str] = None
    new_value: Optional[str] = None
    created_at: datetime
    changed_by_name: Optional[str] = None
    changed_at: Optional[datetime] = None


class TeamOptionItem(BaseModel):
    id: UUID
    name: str

    model_config = ConfigDict(from_attributes=True)


class IssueUserOptionItem(BaseModel):
    id: UUID
    name: str
    email: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


# ==========================================
# Issue Schemas
# ==========================================

class IssueBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None
    issue_category: IssueCategory = IssueCategory.ISSUE
    issue_type_id: UUID
    priority_id: UUID
    severity_id: Optional[UUID] = None
    assignee_id: Optional[UUID] = None
    assignee_ids: Optional[List[UUID]] = Field(default_factory=list)
    team_ids: Optional[List[UUID]] = Field(default_factory=list)
    sprint_id: Optional[UUID] = None
    milestone_id: Optional[UUID] = None
    project_module_id: Optional[UUID] = None
    parent_issue_id: Optional[UUID] = None
    estimated_hours: Optional[Decimal] = Field(None, ge=0)
    actual_hours: Optional[Decimal] = Field(None, ge=0)
    custom_field_values: Dict[str, Any] = Field(default_factory=dict)
    steps_to_reproduce: Optional[str] = None
    expected_behavior: Optional[str] = None
    actual_behavior: Optional[str] = None
    environment: Optional[str] = Field(None, max_length=100)
    regression_flag: bool = False


class IssueCreate(IssueBase):
    project_id: UUID
    workflow_id: Optional[UUID] = None
    current_state_id: Optional[UUID] = None

    @model_validator(mode="after")
    def validate_bug_fields(self):
        if self.issue_category == IssueCategory.BUG:
            if not self.severity_id:
                raise ValueError("severity_id is mandatory for BUG category")
            if not self.steps_to_reproduce:
                raise ValueError("steps_to_reproduce is mandatory for BUG category")
        return self


class IssueUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=255)
    description: Optional[str] = None
    priority_id: Optional[UUID] = None
    severity_id: Optional[UUID] = None
    assignee_id: Optional[UUID] = None
    assignee_ids: Optional[List[UUID]] = None
    team_ids: Optional[List[UUID]] = None
    sprint_id: Optional[UUID] = None
    milestone_id: Optional[UUID] = None
    project_module_id: Optional[UUID] = None
    parent_issue_id: Optional[UUID] = None
    estimated_hours: Optional[Decimal] = Field(None, ge=0)
    actual_hours: Optional[Decimal] = Field(None, ge=0)
    custom_field_values: Optional[Dict[str, Any]] = None
    steps_to_reproduce: Optional[str] = None
    expected_behavior: Optional[str] = None
    actual_behavior: Optional[str] = None
    environment: Optional[str] = Field(None, max_length=100)
    regression_flag: Optional[bool] = None


class TransitionTimeLogInput(BaseModel):
    hours: Decimal = Field(..., gt=0, le=24)
    activity_type: str = Field(default="Bug Fixing", max_length=50)
    spent_date: Optional[date] = None
    description: Optional[str] = None


class IssueTransitionRequest(BaseModel):
    transition_id: UUID
    required_field_values: Optional[Dict[str, Any]] = None
    comment: Optional[str] = None
    time_log: Optional[TransitionTimeLogInput] = None


class IssueApprovalRequestCreate(BaseModel):
    transition_id: UUID
    comment: Optional[str] = None


class IssueApprovalStepPreview(BaseModel):
    step_order: int
    approver_type: str = "ROLE"
    rule_type: str
    approver_roles: List[str] = Field(default_factory=list)
    approver_users: List[str] = Field(default_factory=list)


class IssueValidTransitionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    workflow_id: UUID
    from_state_id: UUID
    to_state_id: UUID
    name: str
    allowed_roles: List[str] = Field(default_factory=list)
    required_fields: List[str] = Field(default_factory=list)
    requires_approval: bool = False
    requires_time_log: bool = False
    approval_rules: Dict[str, Any] = Field(default_factory=dict)
    approval_steps: List[IssueApprovalStepPreview] = Field(default_factory=list)
    has_pending_approval: bool = False
    is_allowed: bool = True


class IssueResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    tenant_id: UUID
    project_id: UUID
    issue_category: str
    issue_key: str
    issue_number: int
    title: str
    description: Optional[str] = None
    issue_type_id: UUID
    priority_id: UUID
    severity_id: Optional[UUID] = None
    workflow_id: UUID
    current_state_id: UUID
    reporter_id: UUID
    assignee_id: Optional[UUID] = None
    sprint_id: Optional[UUID] = None
    milestone_id: Optional[UUID] = None
    project_module_id: Optional[UUID] = None
    parent_issue_id: Optional[UUID] = None
    estimated_hours: Optional[Decimal] = None
    actual_hours: Optional[Decimal] = None
    custom_field_values: Dict[str, Any] = Field(default_factory=dict)
    steps_to_reproduce: Optional[str] = None
    expected_behavior: Optional[str] = None
    actual_behavior: Optional[str] = None
    environment: Optional[str] = None
    regression_flag: bool
    is_deleted: bool
    closed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    # Display / Resolved Fields
    assignees: List[IssueUserOptionItem] = Field(default_factory=list)
    teams: List[TeamOptionItem] = Field(default_factory=list)
    issue_type_name: Optional[str] = None
    priority_name: Optional[str] = None
    priority_color: Optional[str] = None
    severity_name: Optional[str] = None
    severity_color: Optional[str] = None
    status_name: Optional[str] = None
    status_color: Optional[str] = None
    status_category: Optional[str] = None
    reporter_name: Optional[str] = None
    assignee_name: Optional[str] = None
    sprint_name: Optional[str] = None
    milestone_name: Optional[str] = None
    module_name: Optional[str] = None
    content: Optional[str] = None
    author_name: Optional[str] = None
    sla_status: Optional[str] = None
    sla_target_hours: Optional[float] = None
    sla_due_at: Optional[datetime] = None
    sla_remaining_hours: Optional[float] = None
    sla_escalated_at: Optional[str] = None
    sla_escalated_to: Optional[str] = None


class IssueDetailResponse(IssueResponse):
    comments: List[IssueCommentResponse] = Field(default_factory=list)
    history: List[IssueHistoryResponse] = Field(default_factory=list)


class PaginatedIssuesResponse(BaseModel):
    items: List[IssueResponse]
    total: int
    limit: int
    offset: int
