from typing import Optional, List, Dict, Any
from uuid import UUID
from datetime import datetime, date
from pydantic import BaseModel, ConfigDict, Field


# ==========================================
# Test Run Schemas
# ==========================================

class TestRunBase(BaseModel):
    __test__ = False
    name: str = Field(..., min_length=1, max_length=150)
    description: Optional[str] = None
    environment: str = Field("Staging", max_length=50)
    sprint_id: Optional[UUID] = None
    milestone_id: Optional[UUID] = None
    project_module_id: Optional[UUID] = None
    assigned_to_user_id: Optional[UUID] = None
    planned_start_date: Optional[date] = None
    planned_end_date: Optional[date] = None


class TestRunCreate(TestRunBase):
    __test__ = False
    project_id: Optional[UUID] = None
    workflow_id: Optional[UUID] = None
    test_case_ids: Optional[List[UUID]] = None
    include_all_cases: bool = False


class TestRunUpdate(BaseModel):
    __test__ = False
    name: Optional[str] = Field(None, min_length=1, max_length=150)
    description: Optional[str] = None
    environment: Optional[str] = Field(None, max_length=50)
    sprint_id: Optional[UUID] = None
    milestone_id: Optional[UUID] = None
    project_module_id: Optional[UUID] = None
    assigned_to_user_id: Optional[UUID] = None
    planned_start_date: Optional[date] = None
    planned_end_date: Optional[date] = None
    actual_start_at: Optional[datetime] = None
    actual_end_at: Optional[datetime] = None


class TestRunTransitionRequest(BaseModel):
    __test__ = False
    transition_id: UUID


class TestRunSummary(BaseModel):
    __test__ = False
    total: int = 0
    passed: int = 0
    failed: int = 0
    blocked: int = 0
    skipped: int = 0
    untested: int = 0
    not_run: int = 0


class TestRunResponse(BaseModel):
    __test__ = False
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    tenant_id: UUID
    project_id: UUID
    sprint_id: Optional[UUID] = None
    sprint_name: Optional[str] = None
    milestone_id: Optional[UUID] = None
    milestone_name: Optional[str] = None
    project_module_id: Optional[UUID] = None
    module_name: Optional[str] = None
    run_key: str
    run_number: int
    name: str
    description: Optional[str] = None
    environment: str
    workflow_id: UUID
    workflow_name: Optional[str] = None
    current_state_id: UUID
    status: Optional[str] = None
    status_color: Optional[str] = None
    assigned_to_user_id: Optional[UUID] = None
    planned_start_date: Optional[date] = None
    planned_end_date: Optional[date] = None
    actual_start_at: Optional[datetime] = None
    actual_end_at: Optional[datetime] = None
    is_deleted: bool
    created_by_user_id: UUID
    created_by_name: Optional[str] = None
    assigned_to_name: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    selected_case_count: int = 0
    summary: Optional[TestRunSummary] = None


class TestRunCasesUpdate(BaseModel):
    __test__ = False
    test_case_ids: List[UUID] = Field(default_factory=list)


class TestRunCaseItem(BaseModel):
    __test__ = False
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    test_run_id: UUID
    test_case_id: UUID
    sort_order: int = 0
    case_key: Optional[str] = None
    title: Optional[str] = None
    priority_name: Optional[str] = None
    execution_type_name: Optional[str] = None
    sprint_id: Optional[UUID] = None
    sprint_name: Optional[str] = None
    milestone_id: Optional[UUID] = None
    milestone_name: Optional[str] = None
    project_module_id: Optional[UUID] = None
    module_name: Optional[str] = None


class PaginatedTestRunsResponse(BaseModel):
    __test__ = False
    total: int
    limit: int
    offset: int
    items: List[TestRunResponse]


# ==========================================
# Test Execution Result Schemas
# ==========================================

class TestExecutionResultCreate(BaseModel):
    __test__ = False
    test_case_id: UUID
    execution_status_id: Optional[UUID] = None
    status: Optional[str] = None
    actual_result: Optional[str] = None
    comments: Optional[str] = None
    notes: Optional[str] = None
    actual_duration_sec: Optional[int] = Field(None, ge=0)
    executed_at: Optional[datetime] = None
    defect_issue_id: Optional[UUID] = None


class TestExecutionResultUpdate(BaseModel):
    __test__ = False
    execution_status_id: Optional[UUID] = None
    status: Optional[str] = None
    actual_result: Optional[str] = None
    comments: Optional[str] = None
    notes: Optional[str] = None
    actual_duration_sec: Optional[int] = Field(None, ge=0)
    executed_at: Optional[datetime] = None
    defect_issue_id: Optional[UUID] = None


class TestExecutionResultResponse(BaseModel):
    __test__ = False
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    tenant_id: UUID
    project_id: UUID
    test_run_id: UUID
    test_case_id: UUID
    test_case_title: Optional[str] = None
    test_case_key: Optional[str] = None
    attempt_number: int
    execution_status_id: UUID
    status: Optional[str] = None
    status_label: Optional[str] = None
    executed_by_user_id: Optional[UUID] = None
    executed_by_name: Optional[str] = None
    executed_by_email: Optional[str] = None
    executed_at: Optional[datetime] = None
    actual_duration_sec: Optional[int] = None
    notes: Optional[str] = None
    defect_issue_id: Optional[UUID] = None
    created_at: datetime
    updated_at: datetime


class PaginatedExecutionResultsResponse(BaseModel):
    __test__ = False
    total: int
    limit: int
    offset: int
    items: List[TestExecutionResultResponse]
