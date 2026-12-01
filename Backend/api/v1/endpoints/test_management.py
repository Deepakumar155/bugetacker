from typing import Optional, List, Dict, Any
from uuid import UUID
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from core.csv_utils import build_csv_response
from core.database import get_db
from core.dependencies import (
    get_current_user,
    get_current_tenant_id,
    require_any_permission,
)
from models.user import User
from schemas.test_management import (
    TestSuiteCreate,
    TestSuiteUpdate,
    TestSuiteResponse,
    TestSuiteTreeResponse,
    TestCaseCreate,
    TestCaseUpdate,
    TestCaseTransitionRequest,
    TestCaseResponse,
    TestCaseDetailResponse,
    PaginatedTestCasesResponse,
    TestStepCreate,
    TestStepUpdate,
    TestStepResponse,
    TestStepReorderRequest,
)
from services.test_management_service import (
    TestSuiteService,
    TestCaseService,
    TestStepService,
)

router = APIRouter()

TEST_CASE_READ_PERMISSIONS = (
    "admin",
    "test_case:read",
    "test_case:create",
    "test_case:update",
    "test_case:delete",
    "test_case:manage",
)


# ==========================================
# Test Suite Endpoints
# ==========================================

@router.post(
    "/test-suites",
    response_model=TestSuiteResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new test suite"
)
def create_test_suite(
    data: TestSuiteCreate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "test_case:create", "test_case:manage")),
    db: Session = Depends(get_db),
):
    return TestSuiteService.create_suite(
        db=db,
        data=data,
        current_user=current_user,
        tenant_id=tenant_id,
    )


@router.get(
    "/test-suites",
    response_model=List[TestSuiteResponse],
    summary="List test suites"
)
def list_test_suites(
    project_id: Optional[UUID] = Query(None, description="Filter by project"),
    parent_suite_id: Optional[UUID] = Query(None, description="Filter by parent suite"),
    include_deleted: bool = Query(False, description="Include soft-deleted suites"),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*TEST_CASE_READ_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    return TestSuiteService.list_suites(
        db=db,
        tenant_id=tenant_id,
        project_id=project_id,
        parent_suite_id=parent_suite_id,
        include_deleted=include_deleted,
        current_user=current_user,
    )


@router.get(
    "/test-suites/tree",
    response_model=List[TestSuiteTreeResponse],
    summary="Get hierarchical test suite tree for a project"
)
def get_test_suite_tree(
    project_id: UUID = Query(..., description="Project ID"),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*TEST_CASE_READ_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    return TestSuiteService.get_suite_tree(
        db=db,
        tenant_id=tenant_id,
        project_id=project_id,
        current_user=current_user,
    )


@router.get(
    "/test-suites/{suite_id}",
    response_model=TestSuiteResponse,
    summary="Get test suite by ID"
)
def get_test_suite(
    suite_id: UUID,
    include_deleted: bool = Query(False),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*TEST_CASE_READ_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    return TestSuiteService.get_suite_by_id(
        db=db,
        suite_id=suite_id,
        tenant_id=tenant_id,
        include_deleted=include_deleted,
        current_user=current_user,
    )


@router.put(
    "/test-suites/{suite_id}",
    response_model=TestSuiteResponse,
    summary="Update test suite"
)
def update_test_suite(
    suite_id: UUID,
    data: TestSuiteUpdate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "test_case:update", "test_case:manage")),
    db: Session = Depends(get_db),
):
    return TestSuiteService.update_suite(
        db=db,
        suite_id=suite_id,
        data=data,
        current_user=current_user,
        tenant_id=tenant_id,
    )


@router.delete(
    "/test-suites/{suite_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Soft delete test suite"
)
def delete_test_suite(
    suite_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "test_case:delete", "test_case:manage")),
    db: Session = Depends(get_db),
):
    TestSuiteService.soft_delete_suite(
        db=db,
        suite_id=suite_id,
        current_user=current_user,
        tenant_id=tenant_id,
    )


# ==========================================
# Test Case Endpoints
# ==========================================

@router.post(
    "/test-cases",
    response_model=TestCaseResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create test case"
)
def create_test_case(
    data: TestCaseCreate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "test_case:create", "test_case:manage")),
    db: Session = Depends(get_db),
):
    return TestCaseService.create_test_case(
        db=db,
        data=data,
        current_user=current_user,
        tenant_id=tenant_id,
    )


@router.get(
    "/test-cases",
    response_model=PaginatedTestCasesResponse,
    summary="List test cases with filtering and pagination"
)
def list_test_cases(
    project_id: Optional[UUID] = Query(None),
    test_suite_id: Optional[UUID] = Query(None),
    suite_id: Optional[UUID] = Query(None),
    sprint_id: Optional[UUID] = Query(None),
    milestone_id: Optional[UUID] = Query(None),
    project_module_id: Optional[UUID] = Query(None),
    priority_id: Optional[UUID] = Query(None),
    execution_type_id: Optional[UUID] = Query(None),
    current_state_id: Optional[UUID] = Query(None),
    is_active: Optional[bool] = Query(None),
    search: Optional[str] = Query(None),
    include_deleted: bool = Query(False),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*TEST_CASE_READ_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    items, total = TestCaseService.list_test_cases(
        db=db,
        tenant_id=tenant_id,
        project_id=project_id,
        test_suite_id=test_suite_id or suite_id,
        sprint_id=sprint_id,
        milestone_id=milestone_id,
        project_module_id=project_module_id,
        priority_id=priority_id,
        execution_type_id=execution_type_id,
        current_state_id=current_state_id,
        is_active=is_active,
        search=search,
        include_deleted=include_deleted,
        limit=limit,
        offset=offset,
        current_user=current_user,
    )
    return PaginatedTestCasesResponse(total=total, limit=limit, offset=offset, items=items)


@router.get(
    "/test-cases/export/csv",
    summary="Export test cases to CSV",
)
def export_test_cases_csv(
    project_id: Optional[UUID] = Query(None),
    test_suite_id: Optional[UUID] = Query(None),
    suite_id: Optional[UUID] = Query(None),
    sprint_id: Optional[UUID] = Query(None),
    milestone_id: Optional[UUID] = Query(None),
    project_module_id: Optional[UUID] = Query(None),
    priority_id: Optional[UUID] = Query(None),
    execution_type_id: Optional[UUID] = Query(None),
    current_state_id: Optional[UUID] = Query(None),
    is_active: Optional[bool] = Query(None),
    search: Optional[str] = Query(None),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*TEST_CASE_READ_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    items, _ = TestCaseService.list_test_cases(
        db=db,
        tenant_id=tenant_id,
        project_id=project_id,
        test_suite_id=test_suite_id or suite_id,
        sprint_id=sprint_id,
        milestone_id=milestone_id,
        project_module_id=project_module_id,
        priority_id=priority_id,
        execution_type_id=execution_type_id,
        current_state_id=current_state_id,
        is_active=is_active,
        search=search,
        include_deleted=False,
        limit=5000,
        offset=0,
        current_user=current_user,
    )
    headers = [
        "Key",
        "Title",
        "Suite",
        "Priority",
        "Status",
        "Execution Type",
        "Sprint",
        "Milestone",
        "Module",
        "Preconditions",
        "Created By",
        "Created At",
    ]
    rows = []
    for tc in items:
        r = TestCaseResponse.model_validate(tc)
        rows.append([
            r.case_key,
            r.title,
            r.suite_name or "",
            r.priority_name or "",
            r.state_name or "",
            r.execution_type_name or "",
            r.sprint_name or "",
            r.milestone_name or "",
            r.module_name or "",
            r.preconditions or "",
            r.created_by_name or "",
            r.created_at.isoformat() if r.created_at else "",
        ])
    return build_csv_response(headers, rows, "test_cases.csv")


@router.get(
    "/test-cases/{case_id}",
    response_model=TestCaseDetailResponse,
    summary="Get test case detail with steps"
)
def get_test_case(
    case_id: UUID,
    include_deleted: bool = Query(False),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*TEST_CASE_READ_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    case = TestCaseService.get_test_case_by_id(
        db=db,
        case_id=case_id,
        tenant_id=tenant_id,
        include_deleted=include_deleted,
        current_user=current_user,
    )
    steps = TestStepService.list_steps(db=db, test_case_id=case.id, tenant_id=tenant_id, current_user=current_user)
    resp = TestCaseDetailResponse.model_validate(case)
    resp.steps = [TestStepResponse.model_validate(s) for s in steps]
    return resp


@router.put(
    "/test-cases/{case_id}",
    response_model=TestCaseResponse,
    summary="Update test case"
)
def update_test_case(
    case_id: UUID,
    data: TestCaseUpdate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "test_case:update", "test_case:manage")),
    db: Session = Depends(get_db),
):
    return TestCaseService.update_test_case(
        db=db,
        case_id=case_id,
        data=data,
        current_user=current_user,
        tenant_id=tenant_id,
    )


@router.delete(
    "/test-cases/{case_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Soft delete test case"
)
def delete_test_case(
    case_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "test_case:delete", "test_case:manage")),
    db: Session = Depends(get_db),
):
    TestCaseService.soft_delete_test_case(
        db=db,
        case_id=case_id,
        current_user=current_user,
        tenant_id=tenant_id,
    )


@router.post(
    "/test-cases/{case_id}/transitions",
    response_model=TestCaseResponse,
    summary="Transition test case workflow state"
)
def transition_test_case(
    case_id: UUID,
    data: TestCaseTransitionRequest,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "test_case:update", "test_case:manage")),
    db: Session = Depends(get_db),
):
    return TestCaseService.transition_test_case(
        db=db,
        case_id=case_id,
        data=data,
        current_user=current_user,
        tenant_id=tenant_id,
    )


# ==========================================
# Test Step Endpoints
# ==========================================

@router.post(
    "/test-cases/{case_id}/steps",
    response_model=TestStepResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Add step to test case"
)
def add_test_step(
    case_id: UUID,
    data: TestStepCreate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "test_case:update", "test_case:manage")),
    db: Session = Depends(get_db),
):
    return TestStepService.add_step(
        db=db,
        test_case_id=case_id,
        data=data,
        current_user=current_user,
        tenant_id=tenant_id,
    )


@router.get(
    "/test-cases/{case_id}/steps",
    response_model=List[TestStepResponse],
    summary="List steps for a test case"
)
def list_test_steps(
    case_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*TEST_CASE_READ_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    return TestStepService.list_steps(
        db=db,
        test_case_id=case_id,
        tenant_id=tenant_id,
        current_user=current_user,
    )


@router.put(
    "/test-cases/steps/{step_id}",
    response_model=TestStepResponse,
    summary="Update a test step"
)
def update_test_step(
    step_id: UUID,
    data: TestStepUpdate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "test_case:update", "test_case:manage")),
    db: Session = Depends(get_db),
):
    return TestStepService.update_step(
        db=db,
        step_id=step_id,
        data=data,
        current_user=current_user,
        tenant_id=tenant_id,
    )


@router.delete(
    "/test-cases/steps/{step_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a test step and resequence remaining"
)
def delete_test_step(
    step_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "test_case:update", "test_case:manage")),
    db: Session = Depends(get_db),
):
    TestStepService.delete_step(
        db=db,
        step_id=step_id,
        current_user=current_user,
        tenant_id=tenant_id,
    )


@router.post(
    "/test-cases/{case_id}/steps/reorder",
    response_model=List[TestStepResponse],
    summary="Reorder steps for a test case"
)
def reorder_test_steps(
    case_id: UUID,
    data: TestStepReorderRequest,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "test_case:update", "test_case:manage")),
    db: Session = Depends(get_db),
):
    return TestStepService.reorder_steps(
        db=db,
        test_case_id=case_id,
        data=data,
        current_user=current_user,
        tenant_id=tenant_id,
    )
