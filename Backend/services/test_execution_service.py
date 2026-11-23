"""
Phase 6: Test Execution Service
Business logic for test_runs and test_execution_results.
"""
from typing import Optional, List, Tuple, Dict, Any
from uuid import UUID
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import text, or_, func

from models.user import User
from models.master_data import MasterDataOption
from models.test_execution import TestRun, TestExecutionResult
from models.workflow import WorkflowApproval
from schemas.test_execution import (
    TestRunCreate,
    TestRunUpdate,
    TestRunTransitionRequest,
    TestExecutionResultCreate,
    TestExecutionResultUpdate,
    TestRunSummary,
)
from repositories.test_execution_repository import (
    TestRunRepository,
    TestExecutionResultRepository,
)
from repositories.workflow_repository import (
    WorkflowStateRepository,
    WorkflowTransitionRepository,
    WorkflowApprovalRepository,
)
from services.workflow_service import WorkflowService
from services.master_data_service import MasterDataService


class TestRunService:

    @staticmethod
    def _get_project_slug(db: Session, project_id: UUID, tenant_id: UUID) -> str:
        row = db.execute(
            text("SELECT slug FROM projects WHERE id = :p AND tenant_id = :t"),
            {"p": str(project_id), "t": str(tenant_id)},
        ).fetchone()
        if not row:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Project {project_id} not found in this tenant",
            )
        return row[0]

    @staticmethod
    def create_test_run(
        db: Session,
        data: TestRunCreate,
        current_user: User,
        tenant_id: UUID,
    ) -> TestRun:
        # 1. Resolve & validate project + get slug
        target_project_id = data.project_id
        if target_project_id is None:
            proj_row = db.execute(
                text("SELECT id FROM projects WHERE tenant_id = :t AND is_active = true ORDER BY created_at ASC LIMIT 1"),
                {"t": str(tenant_id)},
            ).fetchone()
            if not proj_row:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="No active project found for this tenant",
                )
            target_project_id = proj_row[0]

        slug = TestRunService._get_project_slug(db, target_project_id, tenant_id)

        # 2. Workflow resolution
        if data.workflow_id:
            wf = WorkflowService.get_workflow_by_id(db, data.workflow_id)
            if not wf.is_active:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Assigned workflow is inactive",
                )
            if wf.entity_type != "TEST_RUN":
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Workflow is for '{wf.entity_type}', but test run requires 'TEST_RUN'",
                )
            if wf.tenant_id is not None and wf.tenant_id != tenant_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Workflow belongs to another tenant",
                )
        else:
            wf = WorkflowService.resolve_workflow(
                db=db,
                entity_type="TEST_RUN",
                tenant_id=tenant_id,
                project_id=target_project_id,
            )

        # 3. Get initial state
        initial_state = WorkflowStateRepository.get_initial_state(db, wf.id)
        if not initial_state:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Workflow '{wf.name}' has no initial state configured",
            )

        # 4. Assignee validation
        if data.assigned_to_user_id:
            assignee = db.execute(
                text("SELECT tenant_id, is_platform_admin FROM users WHERE id = :u"),
                {"u": str(data.assigned_to_user_id)},
            ).fetchone()
            if not assignee:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND, detail="Assigned user not found"
                )
            if not assignee[1] and assignee[0] != tenant_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Assigned user does not belong to this tenant",
                )

        # 5. Allocate run_number + run_key (advisory locked)
        run_number, run_key = TestRunRepository.allocate_next_number_and_key(
            db, tenant_id, slug
        )

        # 6. Create
        run = TestRun(
            tenant_id=tenant_id,
            project_id=target_project_id,
            sprint_id=data.sprint_id,
            milestone_id=data.milestone_id,
            run_number=run_number,
            run_key=run_key,
            name=data.name,
            description=data.description,
            environment=data.environment,
            workflow_id=wf.id,
            current_state_id=initial_state.id,
            assigned_to_user_id=data.assigned_to_user_id,
            planned_start_date=data.planned_start_date,
            planned_end_date=data.planned_end_date,
            is_deleted=False,
            created_by_user_id=current_user.id,
        )
        return TestRunRepository.create(db, run)

    @staticmethod
    def get_test_run_by_id(
        db: Session,
        run_id: UUID,
        tenant_id: UUID,
        include_deleted: bool = False,
    ) -> TestRun:
        run = TestRunRepository.get_by_id(db, run_id, tenant_id=tenant_id)
        if not run:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Test run {run_id} not found",
            )
        if run.is_deleted and not include_deleted:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Test run has been deleted",
            )
        return run

    @staticmethod
    def list_test_runs(
        db: Session,
        tenant_id: UUID,
        project_id: Optional[UUID] = None,
        current_state_id: Optional[UUID] = None,
        assigned_to_user_id: Optional[UUID] = None,
        search: Optional[str] = None,
        include_deleted: bool = False,
        limit: int = 50,
        offset: int = 0,
    ) -> Tuple[List[TestRun], int]:
        return TestRunRepository.list_runs(
            db=db,
            tenant_id=tenant_id,
            project_id=project_id,
            current_state_id=current_state_id,
            assigned_to_user_id=assigned_to_user_id,
            search=search,
            include_deleted=include_deleted,
            limit=limit,
            offset=offset,
        )

    @staticmethod
    def update_test_run(
        db: Session,
        run_id: UUID,
        data: TestRunUpdate,
        current_user: User,
        tenant_id: UUID,
    ) -> TestRun:
        run = TestRunService.get_test_run_by_id(db, run_id, tenant_id=tenant_id)
        update_dict = data.model_dump(exclude_unset=True)
        if not update_dict:
            return run

        # Assignee validation
        if "assigned_to_user_id" in update_dict and update_dict["assigned_to_user_id"]:
            assignee = db.execute(
                text("SELECT tenant_id, is_platform_admin FROM users WHERE id = :u"),
                {"u": str(update_dict["assigned_to_user_id"])},
            ).fetchone()
            if not assignee:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND, detail="Assigned user not found"
                )
            if not assignee[1] and assignee[0] != tenant_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Assigned user does not belong to this tenant",
                )

        return TestRunRepository.update(db, run, update_dict)

    @staticmethod
    def transition_test_run(
        db: Session,
        run_id: UUID,
        data: TestRunTransitionRequest,
        current_user: User,
        tenant_id: UUID,
    ) -> TestRun:
        run = TestRunService.get_test_run_by_id(db, run_id, tenant_id=tenant_id)

        # 1. Fetch transition
        trans = WorkflowTransitionRepository.get_by_id(db, data.transition_id)
        if not trans:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Transition not found"
            )

        # 2. Verify containment: transition belongs to run's workflow
        if trans.workflow_id != run.workflow_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Transition does not belong to this run's workflow",
            )
        if trans.from_state_id != run.current_state_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Transition cannot be executed from the current run state",
            )

        # 3. Check allowed roles
        if trans.allowed_roles:
            user_role = current_user.role
            role_name = user_role.role_name if user_role else ""
            role_id_str = str(user_role.id) if user_role else ""
            is_authorized = (
                current_user.is_platform_admin
                or (user_role and user_role.permissions and user_role.permissions.get("admin") is True)
                or role_name in trans.allowed_roles
                or role_id_str in trans.allowed_roles
            )
            if not is_authorized:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Your role is not authorized to execute this transition",
                )

        # 4. Approval gate check
        if trans.requires_approval:
            batches = (
                db.query(WorkflowApproval)
                .filter(
                    WorkflowApproval.test_run_id == run.id,
                    WorkflowApproval.transition_id == trans.id,
                )
                .order_by(WorkflowApproval.created_at.desc())
                .all()
            )
            if not batches:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="This transition requires approval. Please submit for approval first.",
                )
            latest_batch_id = batches[0].approval_batch_id
            batch_rows = WorkflowApprovalRepository.get_batch(db, latest_batch_id)
            if any(r.approval_status in ("PENDING", "REJECTED") for r in batch_rows):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Approval process has not been completed successfully for this transition.",
                )

        # 5. Apply transition
        to_state = WorkflowStateRepository.get_by_id(db, trans.to_state_id)
        run.current_state_id = trans.to_state_id

        # Set actual timestamps when transitioning into/out of active states
        if to_state and to_state.state_category == "IN_PROGRESS" and not run.actual_start_at:
            run.actual_start_at = datetime.now(timezone.utc)
        if to_state and to_state.is_terminal and not run.actual_end_at:
            run.actual_end_at = datetime.now(timezone.utc)

        db.commit()
        db.refresh(run)
        return run

    @staticmethod
    def soft_delete_test_run(
        db: Session, run_id: UUID, current_user: User, tenant_id: UUID
    ) -> None:
        run = TestRunService.get_test_run_by_id(db, run_id, tenant_id=tenant_id)
        TestRunRepository.soft_delete(db, run)

    @staticmethod
    def get_run_summary(
        db: Session, run_id: UUID, tenant_id: UUID
    ) -> TestRunSummary:
        run = TestRunService.get_test_run_by_id(db, run_id, tenant_id=tenant_id)
        raw = TestExecutionResultRepository.get_run_summary(db, run.id, tenant_id)
        return TestRunSummary(
            total=raw.get("total", 0),
            passed=raw.get("passed", 0),
            failed=raw.get("failed", 0),
            blocked=raw.get("blocked", 0),
            skipped=raw.get("skipped", 0),
            untested=raw.get("untested", 0),
            not_run=raw.get("not_run", 0),
        )


class TestExecutionResultService:

    @staticmethod
    def _validate_execution_status(db: Session, execution_status_id: UUID, tenant_id: UUID):
        opt = MasterDataService.get_option_by_id(db, execution_status_id)
        if not opt:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Execution status option not found",
            )
        if opt.category != "TEST_STATUS":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="execution_status_id must reference a TEST_STATUS master data option",
            )
        if opt.tenant_id is not None and opt.tenant_id != tenant_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Execution status option belongs to another tenant",
            )
        if not opt.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Execution status option is inactive",
            )
        return opt

    @staticmethod
    def _resolve_execution_status_id(
        db: Session,
        execution_status_id: Optional[UUID],
        status_str: Optional[str],
        tenant_id: UUID,
    ) -> UUID:
        if execution_status_id is not None:
            TestExecutionResultService._validate_execution_status(
                db, execution_status_id, tenant_id
            )
            return execution_status_id

        if status_str and status_str.strip():
            normalized = status_str.strip().lower()
            opt = (
                db.query(MasterDataOption)
                .filter(
                    MasterDataOption.category == "TEST_STATUS",
                    MasterDataOption.is_active.is_(True),
                    or_(
                        MasterDataOption.tenant_id == tenant_id,
                        MasterDataOption.tenant_id.is_(None),
                    ),
                    or_(
                        func.lower(MasterDataOption.code) == normalized,
                        func.lower(MasterDataOption.display_name) == normalized,
                    ),
                )
                .order_by(MasterDataOption.tenant_id.desc().nullslast())
                .first()
            )
            if not opt:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Unknown test execution status '{status_str}'",
                )
            return opt.id

        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Either execution_status_id or status is required",
        )

    @staticmethod
    def _compose_notes(
        notes: Optional[str],
        actual_result: Optional[str],
        comments: Optional[str],
    ) -> Optional[str]:
        if notes is not None and notes.strip():
            return notes
        parts: List[str] = []
        actual_clean = actual_result.strip() if actual_result else ""
        comments_clean = comments.strip() if comments else ""
        if actual_clean and comments_clean:
            parts.append(f"Actual: {actual_clean}")
            parts.append(comments_clean)
        elif actual_clean:
            parts.append(actual_clean)
        elif comments_clean:
            parts.append(comments_clean)
        return "\n".join(parts) if parts else notes

    @staticmethod
    def _validate_defect_issue(
        db: Session,
        defect_issue_id: UUID,
        project_id: UUID,
        tenant_id: UUID,
    ):
        row = db.execute(
            text(
                "SELECT id FROM issues WHERE id = :i AND tenant_id = :t "
                "AND project_id = :p AND is_deleted = false"
            ),
            {"i": str(defect_issue_id), "t": str(tenant_id), "p": str(project_id)},
        ).fetchone()
        if not row:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Defect issue {defect_issue_id} not found in this project/tenant",
            )

    @staticmethod
    def create_result(
        db: Session,
        test_run_id: UUID,
        data: TestExecutionResultCreate,
        current_user: User,
        tenant_id: UUID,
    ) -> TestExecutionResult:
        # 1. Validate the test run exists and belongs to this tenant
        run = TestRunService.get_test_run_by_id(db, test_run_id, tenant_id=tenant_id)

        # 2. Validate test case exists in the same project + tenant
        tc_row = db.execute(
            text(
                "SELECT id, project_id, tenant_id FROM test_cases "
                "WHERE id = :c AND tenant_id = :t AND project_id = :p AND is_deleted = false"
            ),
            {
                "c": str(data.test_case_id),
                "t": str(tenant_id),
                "p": str(run.project_id),
            },
        ).fetchone()
        if not tc_row:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Test case {data.test_case_id} not found in this project/tenant",
            )

        # 3. Resolve & validate execution status MDO
        resolved_status_id = TestExecutionResultService._resolve_execution_status_id(
            db, data.execution_status_id, data.status, tenant_id
        )

        # 4. Defect issue cross-boundary validation
        if data.defect_issue_id:
            TestExecutionResultService._validate_defect_issue(
                db, data.defect_issue_id, run.project_id, tenant_id
            )

        # 5. Auto-increment attempt number
        attempt_number = TestExecutionResultRepository.next_attempt_number(
            db, test_run_id, data.test_case_id
        )

        composed_notes = TestExecutionResultService._compose_notes(
            data.notes, data.actual_result, data.comments
        )

        # 6. Create result
        result = TestExecutionResult(
            tenant_id=tenant_id,
            project_id=run.project_id,
            test_run_id=test_run_id,
            test_case_id=data.test_case_id,
            attempt_number=attempt_number,
            execution_status_id=resolved_status_id,
            executed_by_user_id=current_user.id,
            executed_at=data.executed_at or datetime.now(timezone.utc),
            actual_duration_sec=data.actual_duration_sec,
            notes=composed_notes,
            defect_issue_id=data.defect_issue_id,
        )
        return TestExecutionResultRepository.create(db, result)

    @staticmethod
    def get_result_by_id(
        db: Session, result_id: UUID, tenant_id: UUID
    ) -> TestExecutionResult:
        r = TestExecutionResultRepository.get_by_id(db, result_id, tenant_id=tenant_id)
        if not r:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Execution result {result_id} not found",
            )
        return r

    @staticmethod
    def list_results(
        db: Session,
        test_run_id: UUID,
        tenant_id: UUID,
        test_case_id: Optional[UUID] = None,
        execution_status_id: Optional[UUID] = None,
        limit: int = 100,
        offset: int = 0,
    ) -> Tuple[List[TestExecutionResult], int]:
        # Verify run exists
        TestRunService.get_test_run_by_id(db, test_run_id, tenant_id=tenant_id)
        return TestExecutionResultRepository.list_by_run(
            db=db,
            test_run_id=test_run_id,
            tenant_id=tenant_id,
            test_case_id=test_case_id,
            execution_status_id=execution_status_id,
            limit=limit,
            offset=offset,
        )

    @staticmethod
    def update_result(
        db: Session,
        result_id: UUID,
        data: TestExecutionResultUpdate,
        current_user: User,
        tenant_id: UUID,
    ) -> TestExecutionResult:
        result = TestExecutionResultService.get_result_by_id(db, result_id, tenant_id)
        update_dict = data.model_dump(exclude_unset=True)
        if not update_dict:
            return result

        # Only the original executor or admins can update
        is_executor = str(result.executed_by_user_id) == str(current_user.id)
        is_admin = current_user.is_platform_admin or (
            current_user.role and current_user.role.permissions and
            current_user.role.permissions.get("admin") is True
        )
        if not (is_executor or is_admin):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only the original executor or an admin can update this result",
            )

        status_str = update_dict.pop("status", None)
        actual_result = update_dict.pop("actual_result", None)
        comments = update_dict.pop("comments", None)

        if "execution_status_id" in update_dict and update_dict["execution_status_id"] is not None:
            TestExecutionResultService._validate_execution_status(
                db, update_dict["execution_status_id"], tenant_id
            )
        elif status_str is not None:
            update_dict["execution_status_id"] = TestExecutionResultService._resolve_execution_status_id(
                db, None, status_str, tenant_id
            )

        if "notes" not in update_dict and (actual_result is not None or comments is not None):
            composed = TestExecutionResultService._compose_notes(None, actual_result, comments)
            if composed is not None:
                update_dict["notes"] = composed

        if "defect_issue_id" in update_dict and update_dict["defect_issue_id"]:
            TestExecutionResultService._validate_defect_issue(
                db, update_dict["defect_issue_id"], result.project_id, tenant_id
            )

        return TestExecutionResultRepository.update(db, result, update_dict)
