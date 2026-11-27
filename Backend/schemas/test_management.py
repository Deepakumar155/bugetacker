from typing import Optional, List, Dict, Any
from uuid import UUID
from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, computed_field


# ==========================================
# Test Step Schemas
# ==========================================

class TestStepBase(BaseModel):
    __test__ = False
    step_number: Optional[int] = Field(None, gt=0, description="1-based positive step ordering")
    action: str = Field(..., min_length=1, description="Action or instruction performed")
    expected_result: Optional[str] = Field(None, description="Expected outcome or assertion")
    test_data: Optional[str] = Field(None, description="Test data parameters or payload")


class TestStepCreate(TestStepBase):
    __test__ = False
    pass


class TestStepUpdate(BaseModel):
    __test__ = False
    step_number: Optional[int] = Field(None, gt=0)
    action: Optional[str] = Field(None, min_length=1)
    expected_result: Optional[str] = Field(None, min_length=1)
    test_data: Optional[str] = None


class TestStepResponse(BaseModel):
    __test__ = False
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    tenant_id: UUID
    test_case_id: UUID
    step_number: int
    action: str
    expected_result: str
    test_data: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class TestStepReorderItem(BaseModel):
    __test__ = False
    step_id: UUID
    new_step_number: int = Field(..., gt=0)


class TestStepReorderRequest(BaseModel):
    __test__ = False
    steps: List[TestStepReorderItem]


# ==========================================
# Test Suite Schemas
# ==========================================

class TestSuiteBase(BaseModel):
    __test__ = False
    name: str = Field(..., min_length=1, max_length=100)
    description: Optional[str] = None
    parent_suite_id: Optional[UUID] = None
    project_module_id: Optional[UUID] = None
    sort_order: int = Field(0, ge=0)


class TestSuiteCreate(TestSuiteBase):
    __test__ = False
    project_id: UUID


class TestSuiteUpdate(BaseModel):
    __test__ = False
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    description: Optional[str] = None
    parent_suite_id: Optional[UUID] = None
    project_module_id: Optional[UUID] = None
    sort_order: Optional[int] = Field(None, ge=0)


class TestSuiteResponse(BaseModel):
    __test__ = False
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    tenant_id: UUID
    project_id: UUID
    project_module_id: Optional[UUID] = None
    parent_suite_id: Optional[UUID] = None
    name: str
    description: Optional[str] = None
    sort_order: int
    is_deleted: bool
    created_at: datetime
    updated_at: datetime
    case_count: Optional[int] = 0


class TestSuiteTreeResponse(TestSuiteResponse):
    __test__ = False
    sub_suites: List["TestSuiteTreeResponse"] = []


# ==========================================
# Test Case Schemas
# ==========================================

class TestCaseBase(BaseModel):
    __test__ = False
    title: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None
    preconditions: Optional[str] = None
    expected_results: Optional[str] = None
    priority_id: Optional[UUID] = None
    priority: Optional[str] = None
    execution_type_id: Optional[UUID] = None
    test_type: Optional[str] = None
    estimated_duration_sec: int = Field(300, ge=0)
    custom_field_values: Dict[str, Any] = Field(default_factory=dict)
    is_active: bool = True


class TestCaseCreate(TestCaseBase):
    __test__ = False
    project_id: Optional[UUID] = None
    test_suite_id: Optional[UUID] = None
    suite_id: Optional[UUID] = None
    sprint_id: Optional[UUID] = None
    milestone_id: Optional[UUID] = None
    project_module_id: Optional[UUID] = None
    workflow_id: Optional[UUID] = None
    current_state_id: Optional[UUID] = None
    steps: Optional[List[TestStepCreate]] = None


class TestCaseUpdate(BaseModel):
    __test__ = False
    title: Optional[str] = Field(None, min_length=1, max_length=255)
    description: Optional[str] = None
    preconditions: Optional[str] = None
    expected_results: Optional[str] = None
    test_suite_id: Optional[UUID] = None
    suite_id: Optional[UUID] = None
    sprint_id: Optional[UUID] = None
    milestone_id: Optional[UUID] = None
    project_module_id: Optional[UUID] = None
    priority_id: Optional[UUID] = None
    priority: Optional[str] = None
    execution_type_id: Optional[UUID] = None
    test_type: Optional[str] = None
    estimated_duration_sec: Optional[int] = Field(None, ge=0)
    custom_field_values: Optional[Dict[str, Any]] = None
    is_active: Optional[bool] = None


class TestCaseTransitionRequest(BaseModel):
    __test__ = False
    transition_id: UUID
    required_field_values: Optional[Dict[str, Any]] = None


class TestCaseResponse(BaseModel):
    __test__ = False
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    tenant_id: UUID
    project_id: UUID
    project_name: Optional[str] = None
    project_key: Optional[str] = None
    test_suite_id: UUID
    suite_name: Optional[str] = None
    sprint_id: Optional[UUID] = None
    sprint_name: Optional[str] = None
    milestone_id: Optional[UUID] = None
    milestone_name: Optional[str] = None
    project_module_id: Optional[UUID] = None
    module_name: Optional[str] = None
    case_key: str
    case_number: int
    title: str
    preconditions: Optional[str] = None
    priority_id: UUID
    priority_name: Optional[str] = None
    execution_type_id: UUID
    execution_type_name: Optional[str] = None
    workflow_id: UUID
    workflow_name: Optional[str] = None
    current_state_id: UUID
    state_name: Optional[str] = None
    state_color: Optional[str] = None
    state_category: Optional[str] = None
    allow_test_run: bool = True
    estimated_duration_sec: int
    custom_field_values: Dict[str, Any]
    is_active: bool
    is_deleted: bool
    created_by_user_id: UUID
    created_by_name: Optional[str] = None
    created_by_email: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    @computed_field
    @property
    def description(self) -> Optional[str]:
        if isinstance(self.custom_field_values, dict):
            return self.custom_field_values.get("description")
        return None

    @computed_field
    @property
    def expected_results(self) -> Optional[str]:
        if isinstance(self.custom_field_values, dict):
            return self.custom_field_values.get("expected_results")
        return None


class TestCaseDetailResponse(TestCaseResponse):
    __test__ = False
    steps: List[TestStepResponse] = []


class PaginatedTestCasesResponse(BaseModel):
    total: int
    limit: int
    offset: int
    items: List[TestCaseResponse]
