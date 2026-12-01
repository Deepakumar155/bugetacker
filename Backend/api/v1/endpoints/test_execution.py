from typing import Optional, List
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

TEST_RUN_READ_PERMISSIONS = (
    "admin",
    "test_runs:read",
    "test_runs:create",
    "test_runs:update",
    "test_runs:execute",
    "test_runs:delete",
    "test:read",
    "test:write",
)
from schemas.test_execution import (
    TestRunCreate,
    TestRunUpdate,
    TestRunCasesUpdate,
    TestRunCaseItem,
    TestRunTransitionRequest,
    TestRunResponse,
    TestRunSummary,
    PaginatedTestRunsResponse,
    TestExecutionResultCreate,
    TestExecutionResultUpdate,
    TestExecutionResultResponse,
    PaginatedExecutionResultsResponse,
)
from services.test_execution_service import TestRunService, TestExecutionResultService

router = APIRouter()


# ==========================================
# Test Run Endpoints
# ==========================================

@router.post(
    "/test-runs",
    response_model=TestRunResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["Test Execution & Run Management"],
    summary="Create a test run",
)
def create_test_run(
    data: TestRunCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission("test_runs:create", "test:write", "admin")),
    tenant_id: UUID = Depends(get_current_tenant_id),
):
    run = TestRunService.create_test_run(db, data, current_user, tenant_id)
    return TestRunResponse.model_validate(run).model_copy(
        update={"summary": TestRunService.get_run_summary(db, run.id, tenant_id)}
    )


@router.get(
    "/test-runs",
    response_model=PaginatedTestRunsResponse,
    tags=["Test Execution & Run Management"],
    summary="List test runs",
)
def list_test_runs(
    project_id: Optional[UUID] = Query(None),
    sprint_id: Optional[UUID] = Query(None),
    milestone_id: Optional[UUID] = Query(None),
    project_module_id: Optional[UUID] = Query(None),
    current_state_id: Optional[UUID] = Query(None),
    assigned_to_user_id: Optional[UUID] = Query(None),
    search: Optional[str] = Query(None),
    include_deleted: bool = Query(False),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(*TEST_RUN_READ_PERMISSIONS)),
    tenant_id: UUID = Depends(get_current_tenant_id),
):
    items, total = TestRunService.list_test_runs(
        db=db,
        tenant_id=tenant_id,
        project_id=project_id,
        sprint_id=sprint_id,
        milestone_id=milestone_id,
        project_module_id=project_module_id,
        current_state_id=current_state_id,
        assigned_to_user_id=assigned_to_user_id,
        search=search,
        include_deleted=include_deleted,
        limit=limit,
        offset=offset,
        current_user=current_user,
    )
    enriched_items = [
        TestRunResponse.model_validate(r).model_copy(
            update={"summary": TestRunService.get_run_summary(db, r.id, tenant_id, current_user=current_user)}
        )
        for r in items
    ]
    return PaginatedTestRunsResponse(total=total, limit=limit, offset=offset, items=enriched_items)


@router.get(
    "/test-runs/export/csv",
    tags=["Test Execution & Run Management"],
    summary="Export test runs to CSV",
)
def export_test_runs_csv(
    project_id: Optional[UUID] = Query(None),
    sprint_id: Optional[UUID] = Query(None),
    milestone_id: Optional[UUID] = Query(None),
    project_module_id: Optional[UUID] = Query(None),
    current_state_id: Optional[UUID] = Query(None),
    assigned_to_user_id: Optional[UUID] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(*TEST_RUN_READ_PERMISSIONS)),
    tenant_id: UUID = Depends(get_current_tenant_id),
):
    items, _ = TestRunService.list_test_runs(
        db=db,
        tenant_id=tenant_id,
        project_id=project_id,
        sprint_id=sprint_id,
        milestone_id=milestone_id,
        project_module_id=project_module_id,
        current_state_id=current_state_id,
        assigned_to_user_id=assigned_to_user_id,
        search=search,
        include_deleted=False,
        limit=5000,
        offset=0,
        current_user=current_user,
    )
    headers = [
        "Run Key",
        "Name",
        "Environment",
        "Status",
        "Total Cases",
        "Passed",
        "Failed",
        "Blocked",
        "Skipped",
        "Untested",
        "Pass Rate (%)",
        "Started At",
        "Completed At",
        "Created At",
    ]
    rows = []
    for item in items:
        r = TestRunResponse.model_validate(item)
        summary = TestRunService.get_run_summary(db, item.id, tenant_id, current_user=current_user)
        total_cases = summary.total if summary else 0
        passed = summary.passed if summary else 0
        pass_rate = round((passed / total_cases) * 100, 1) if total_cases > 0 else 0.0
        rows.append([
            r.run_key,
            r.name,
            r.environment,
            r.status or "",
            total_cases,
            passed,
            summary.failed if summary else 0,
            summary.blocked if summary else 0,
            summary.skipped if summary else 0,
            summary.untested if summary else 0,
            pass_rate,
            r.actual_start_at.isoformat() if r.actual_start_at else "",
            r.actual_end_at.isoformat() if r.actual_end_at else "",
            r.created_at.isoformat() if r.created_at else "",
        ])
    return build_csv_response(headers, rows, "test_runs.csv")


@router.get(
    "/test-runs/{run_id}",
    response_model=TestRunResponse,
    tags=["Test Execution & Run Management"],
    summary="Get a test run by ID",
)
def get_test_run(
    run_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(*TEST_RUN_READ_PERMISSIONS)),
    tenant_id: UUID = Depends(get_current_tenant_id),
):
    run = TestRunService.get_test_run_by_id(db, run_id, tenant_id=tenant_id, current_user=current_user)
    return TestRunResponse.model_validate(run).model_copy(
        update={"summary": TestRunService.get_run_summary(db, run.id, tenant_id, current_user=current_user)}
    )


@router.get(
    "/test-runs/{run_id}/summary",
    response_model=TestRunSummary,
    tags=["Test Execution & Run Management"],
    summary="Get execution summary for a test run",
)
def get_run_summary(
    run_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(*TEST_RUN_READ_PERMISSIONS)),
    tenant_id: UUID = Depends(get_current_tenant_id),
):
    return TestRunService.get_run_summary(db, run_id, tenant_id, current_user=current_user)


@router.put(
    "/test-runs/{run_id}",
    response_model=TestRunResponse,
    tags=["Test Execution & Run Management"],
    summary="Update a test run",
)
def update_test_run(
    run_id: UUID,
    data: TestRunUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission("test_runs:update", "test:write", "admin")),
    tenant_id: UUID = Depends(get_current_tenant_id),
):
    run = TestRunService.update_test_run(db, run_id, data, current_user, tenant_id)
    return TestRunResponse.model_validate(run).model_copy(
        update={"summary": TestRunService.get_run_summary(db, run.id, tenant_id, current_user=current_user)}
    )


@router.get(
    "/test-runs/{run_id}/cases",
    response_model=List[TestRunCaseItem],
    tags=["Test Execution & Run Management"],
    summary="List test cases scoped to a test run",
)
def list_test_run_cases(
    run_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(*TEST_RUN_READ_PERMISSIONS)),
    tenant_id: UUID = Depends(get_current_tenant_id),
):
    return TestRunService.list_run_cases(db, run_id, tenant_id, current_user=current_user)


@router.put(
    "/test-runs/{run_id}/cases",
    response_model=List[TestRunCaseItem],
    tags=["Test Execution & Run Management"],
    summary="Update test cases scoped to a test run",
)
def update_test_run_cases(
    run_id: UUID,
    data: TestRunCasesUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission("test_runs:update", "test_runs:create", "test:write", "admin")),
    tenant_id: UUID = Depends(get_current_tenant_id),
):
    return TestRunService.update_run_cases(
        db=db,
        run_id=run_id,
        test_case_ids=data.test_case_ids,
        current_user=current_user,
        tenant_id=tenant_id,
    )


@router.post(
    "/test-runs/{run_id}/transitions",
    response_model=TestRunResponse,
    tags=["Test Execution & Run Management"],
    summary="Advance a test run to the next workflow state",
)
def transition_test_run(
    run_id: UUID,
    data: TestRunTransitionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission("test_runs:execute", "test_runs:update", "test:write", "admin")),
    tenant_id: UUID = Depends(get_current_tenant_id),
):
    return TestRunService.transition_test_run(db, run_id, data, current_user, tenant_id)


@router.delete(
    "/test-runs/{run_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["Test Execution & Run Management"],
    summary="Soft-delete a test run",
)
def delete_test_run(
    run_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission("test_runs:delete", "test:write", "admin")),
    tenant_id: UUID = Depends(get_current_tenant_id),
):
    TestRunService.soft_delete_test_run(db, run_id, current_user, tenant_id)


# ==========================================
# Test Execution Result Endpoints
# ==========================================

@router.post(
    "/test-runs/{run_id}/results",
    response_model=TestExecutionResultResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["Test Execution & Run Management"],
    summary="Record a test execution result",
)
def create_execution_result(
    run_id: UUID,
    data: TestExecutionResultCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission("test_runs:execute", "test_results:create", "test:write", "admin")),
    tenant_id: UUID = Depends(get_current_tenant_id),
):
    return TestExecutionResultService.create_result(db, run_id, data, current_user, tenant_id)


@router.get(
    "/test-runs/{run_id}/results",
    response_model=PaginatedExecutionResultsResponse,
    tags=["Test Execution & Run Management"],
    summary="List execution results for a test run",
)
def list_execution_results(
    run_id: UUID,
    test_case_id: Optional[UUID] = Query(None),
    execution_status_id: Optional[UUID] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(*TEST_RUN_READ_PERMISSIONS, "test_results:read")),
    tenant_id: UUID = Depends(get_current_tenant_id),
):
    items, total = TestExecutionResultService.list_results(
        db=db,
        test_run_id=run_id,
        tenant_id=tenant_id,
        test_case_id=test_case_id,
        execution_status_id=execution_status_id,
        limit=limit,
        offset=offset,
        current_user=current_user,
    )
    return PaginatedExecutionResultsResponse(total=total, limit=limit, offset=offset, items=items)


@router.get(
    "/test-runs/{run_id}/results/{result_id}",
    response_model=TestExecutionResultResponse,
    tags=["Test Execution & Run Management"],
    summary="Get a single execution result",
)
def get_execution_result(
    run_id: UUID,
    result_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(*TEST_RUN_READ_PERMISSIONS, "test_results:read")),
    tenant_id: UUID = Depends(get_current_tenant_id),
):
    res = TestExecutionResultService.get_result_by_id(db, result_id, tenant_id, current_user=current_user)
    if res.test_run_id != run_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Execution result does not belong to this test run")
    return res


@router.put(
    "/test-runs/{run_id}/results/{result_id}",
    response_model=TestExecutionResultResponse,
    tags=["Test Execution & Run Management"],
    summary="Update a test execution result",
)
def update_execution_result(
    run_id: UUID,
    result_id: UUID,
    data: TestExecutionResultUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission("test_runs:execute", "test_results:update", "test:write", "admin")),
    tenant_id: UUID = Depends(get_current_tenant_id),
):
    res = TestExecutionResultService.get_result_by_id(db, result_id, tenant_id, current_user=current_user)
    if res.test_run_id != run_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Execution result does not belong to this test run")
    return TestExecutionResultService.update_result(db, result_id, data, current_user, tenant_id)
