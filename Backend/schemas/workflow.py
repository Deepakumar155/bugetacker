from enum import Enum
from typing import Optional, List, Dict, Any
from uuid import UUID
from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, field_validator
import re


class WorkflowEntityType(str, Enum):
    ISSUE = "ISSUE"
    BUG = "BUG"
    TEST_CASE = "TEST_CASE"
    TEST_RUN = "TEST_RUN"


class StateCategory(str, Enum):
    OPEN = "OPEN"
    IN_PROGRESS = "IN_PROGRESS"
    UNDER_REVIEW = "UNDER_REVIEW"
    RESOLVED = "RESOLVED"
    CLOSED = "CLOSED"


class RuleType(str, Enum):
    ANY = "ANY"
    ALL = "ALL"


class ApprovalStatus(str, Enum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"
    CANCELLED = "CANCELLED"
    SUPERSEDED = "SUPERSEDED"


# ==========================================
# State Schemas
# ==========================================

class WorkflowStateBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=50)
    state_category: StateCategory
    color_hex: str = Field("#6B7280", max_length=7)
    is_initial: bool = False
    is_terminal: bool = False
    sort_order: int = Field(0, ge=0)
    rules: Dict[str, bool] = Field(default_factory=dict)

    @field_validator("color_hex")
    @classmethod
    def validate_color_hex(cls, v: str) -> str:
        clean = v.strip().upper()
        if not re.match(r"^#[0-9A-Fa-f]{6}$", clean):
            raise ValueError("color_hex must be a valid 6-character hex color (e.g. #3B82F6)")
        return clean


class WorkflowStateCreate(WorkflowStateBase):
    workflow_id: UUID


class WorkflowStateUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=50)
    state_category: Optional[StateCategory] = None
    color_hex: Optional[str] = Field(None, max_length=7)
    is_initial: Optional[bool] = None
    is_terminal: Optional[bool] = None
    sort_order: Optional[int] = Field(None, ge=0)
    rules: Optional[Dict[str, bool]] = None

    @field_validator("color_hex")
    @classmethod
    def validate_color_hex(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        clean = v.strip().upper()
        if not re.match(r"^#[0-9A-Fa-f]{6}$", clean):
            raise ValueError("color_hex must be a valid 6-character hex color")
        return clean


class WorkflowStateResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    workflow_id: UUID
    name: str
    state_category: str
    color_hex: str
    is_initial: bool
    is_terminal: bool
    sort_order: int
    rules: Dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


# ==========================================
# Transition Schemas
# ==========================================

class WorkflowTransitionBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=50)
    from_state_id: UUID
    to_state_id: UUID
    allowed_roles: List[str] = Field(default_factory=list)
    required_fields: List[str] = Field(default_factory=list)
    requires_approval: bool = False
    requires_time_log: bool = False
    approval_rules: Dict[str, Any] = Field(default_factory=dict)

    @field_validator("to_state_id")
    @classmethod
    def validate_distinct_states(cls, v: UUID, info) -> UUID:
        from_state = info.data.get("from_state_id")
        if from_state and from_state == v:
            raise ValueError("from_state_id and to_state_id cannot be identical")
        return v


class WorkflowTransitionCreate(WorkflowTransitionBase):
    workflow_id: UUID


class WorkflowTransitionUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=50)
    from_state_id: Optional[UUID] = None
    to_state_id: Optional[UUID] = None
    allowed_roles: Optional[List[str]] = None
    required_fields: Optional[List[str]] = None
    requires_approval: Optional[bool] = None
    requires_time_log: Optional[bool] = None
    approval_rules: Optional[Dict[str, Any]] = None


class WorkflowTransitionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    workflow_id: UUID
    from_state_id: UUID
    to_state_id: UUID
    name: str
    allowed_roles: List[str]
    required_fields: List[str]
    requires_approval: bool
    requires_time_log: bool = False
    approval_rules: Dict[str, Any]
    is_allowed: bool = True
    created_at: datetime


# ==========================================
# Workflow Schemas
# ==========================================

class WorkflowBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    entity_type: WorkflowEntityType
    description: Optional[str] = None
    is_default: bool = False


class WorkflowCreate(WorkflowBase):
    project_id: Optional[UUID] = None


class WorkflowUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    description: Optional[str] = None
    is_default: Optional[bool] = None
    is_active: Optional[bool] = None


class WorkflowCloneRequest(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    description: Optional[str] = None
    is_default: bool = True
    project_id: Optional[UUID] = None


class WorkflowResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    tenant_id: Optional[UUID] = None
    project_id: Optional[UUID] = None
    name: str
    entity_type: str
    description: Optional[str] = None
    is_default: bool
    is_active: bool
    created_at: datetime
    updated_at: datetime
    states: List[WorkflowStateResponse] = Field(default_factory=list)
    transitions: List[WorkflowTransitionResponse] = Field(default_factory=list)


class WorkflowDefaultSummaryItem(BaseModel):
    entity_type: WorkflowEntityType
    is_system_default: bool
    workflow: WorkflowResponse


# ==========================================
# Approval Schemas
# ==========================================

class ApprovalSubmissionStep(BaseModel):
    step_order: int = Field(1, ge=1)
    rule_type: RuleType = RuleType.ANY
    approver_role_id: Optional[UUID] = None
    approver_user_id: Optional[UUID] = None

    @field_validator("approver_user_id")
    @classmethod
    def validate_single_target(cls, v: Optional[UUID], info) -> Optional[UUID]:
        role_id = info.data.get("approver_role_id")
        if (role_id is None and v is None) or (role_id is not None and v is not None):
            raise ValueError("Exactly one of approver_role_id or approver_user_id must be provided")
        return v


class WorkflowApprovalSubmitRequest(BaseModel):
    transition_id: UUID
    issue_id: Optional[UUID] = None
    test_run_id: Optional[UUID] = None
    steps: List[ApprovalSubmissionStep] = Field(..., min_length=1)

    @field_validator("test_run_id")
    @classmethod
    def validate_target(cls, v: Optional[UUID], info) -> Optional[UUID]:
        issue_id = info.data.get("issue_id")
        if (issue_id is None and v is None) or (issue_id is not None and v is not None):
            raise ValueError("Exactly one of issue_id or test_run_id must be provided")
        return v


class ApprovalDecisionRequest(BaseModel):
    decision: str = Field(..., pattern=r"^(APPROVED|REJECTED)$")
    decision_notes: Optional[str] = None


class WorkflowApprovalResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    tenant_id: UUID
    approval_batch_id: UUID
    issue_id: Optional[UUID] = None
    test_run_id: Optional[UUID] = None
    transition_id: UUID
    step_order: int
    rule_type: str
    approver_role_id: Optional[UUID] = None
    approver_user_id: Optional[UUID] = None
    submitter_id: UUID
    approval_status: str
    decided_by_user_id: Optional[UUID] = None
    decision_notes: Optional[str] = None
    decision_at: Optional[datetime] = None
    created_at: datetime


class ApprovalDecisionResponse(BaseModel):
    decision: str
    batch_id: UUID
    all_steps_approved: bool
    batch_status: str
    approval: WorkflowApprovalResponse


class WorkflowApprovalListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    tenant_id: UUID
    approval_batch_id: UUID
    issue_id: Optional[UUID] = None
    test_run_id: Optional[UUID] = None
    transition_id: UUID
    step_order: int
    rule_type: str
    approver_role_id: Optional[UUID] = None
    approver_user_id: Optional[UUID] = None
    submitter_id: UUID
    approval_status: str
    decided_by_user_id: Optional[UUID] = None
    decision_notes: Optional[str] = None
    decision_at: Optional[datetime] = None
    created_at: datetime

    issue_key: Optional[str] = None
    issue_title: Optional[str] = None
    issue_category: Optional[str] = None
    transition_name: Optional[str] = None
    from_state_name: Optional[str] = None
    to_state_name: Optional[str] = None
    submitter_name: Optional[str] = None
    approver_role_name: Optional[str] = None
    approver_user_name: Optional[str] = None
    decided_by_name: Optional[str] = None
    is_current_step: bool = False
    can_decide: bool = False
    total_steps: int = 1

