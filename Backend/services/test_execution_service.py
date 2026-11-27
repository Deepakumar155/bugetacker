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
from models.test_execution import TestRun, TestRunCase, TestExecutionResult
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
    TestRunCaseRepository,
    TestExecutionResultRepository,
)
from repositories.workflow_repository import (
    WorkflowStateRepository,
    WorkflowTransitionRepository,
    WorkflowApprovalRepository,
)
from core.access_scope import ensure_project_access, ensure_user_assigned_to_project, get_accessible_project_ids, is_workspace_admin
from services.workflow_service import (
    WorkflowService,
    ensure_state_rule,
    is_state_rule_allowed,
    is_user_allowed_for_transition,
)
from services.master_data_service import MasterDataService


class TestRunService:

    @staticmethod
    def _is_run_terminal(state) -> bool:
        return bool(state and (state.is_terminal or state.state_category in ("RESOLVED", "CLOSED")))

    @staticmethod
    def _is_run_paused(state) -> bool:
        return bool(state and (state.name or "").strip().lower() == "paused")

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
    def _validate_scope_links(
        db: Session,
        project_id: UUID,
        sprint_id: Optional[UUID],
        milestone_id: Optional[UUID],
        project_module_id: Optional[UUID],
    ) -> None:
        if sprint_id is not None and milestone_id is not None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Test run cannot belong to both a sprint and a milestone",
            )
        if sprint_id is not None:
            sp = db.execute(
                text("SELECT id FROM sprints WHERE id = :s AND project_id = :p"),
                {"s": str(sprint_id), "p": str(project_id)},
            ).fetchone()
            if not sp:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Sprint not found in the selected project",
                )
        if milestone_id is not None:
            ms = db.execute(
                text("SELECT id FROM milestones WHERE id = :m AND project_id = :p"),
                {"m": str(milestone_id), "p": str(project_id)},
            ).fetchone()
            if not ms:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Milestone not found in the selected project",
                )
        if project_module_id is not None:
            mod = db.execute(
                text("SELECT id, sprint_id, milestone_id FROM project_modules WHERE id = :pm AND project_id = :p"),
                {"pm": str(project_module_id), "p": str(project_id)},
            ).fetchone()
            if not mod:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Module not found in the selected project",
                )
            if sprint_id is not None and mod[1] is not None and str(mod[1]) != str(sprint_id):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Selected module belongs to a different sprint",
                )
            if milestone_id is not None and mod[2] is not None and str(mod[2]) != str(milestone_id):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Selected module belongs to a different milestone",
                )

    @staticmethod
    def _validate_case_ids_for_project(
        db: Session,
        tenant_id: UUID,
        project_id: UUID,
        case_ids: List[UUID],
    ) -> List[UUID]:
        ordered_ids = list(dict.fromkeys(case_ids))
        if not ordered_ids:
            return []
        valid_rows = db.execute(
            text(
                "SELECT tc.id, tc.case_key, ws.name, ws.is_terminal, ws.state_category, ws.rules FROM test_cases tc "
                "JOIN workflow_states ws ON ws.id = tc.current_state_id "
                "WHERE tc.id = ANY(:ids) AND tc.tenant_id = :t AND tc.project_id = :p AND tc.is_deleted = false"
            ),
            {"ids": ordered_ids, "t": str(tenant_id), "p": str(project_id)},
        ).fetchall()
        valid_set = {row[0] for row in valid_rows}
        if len(valid_set) != len(ordered_ids):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="One or more selected test cases are invalid or belong to another project",
            )
        for row in valid_rows:
            _, case_key, state_name, is_term, st_cat, st_rules = row
            rules = st_rules or {}
            if "allow_test_run" in rules and rules["allow_test_run"] is not None:
                allowed = bool(rules["allow_test_run"])
            else:
                allowed = not (is_term or st_cat == "CLOSED")
            if not allowed:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Test case {case_key or ''} is in '{state_name}' state and cannot be added to a test run".strip(),
                )
        return ordered_ids

    @staticmethod
    def _resolve_initial_case_ids(
        db: Session,
        tenant_id: UUID,
        project_id: UUID,
        data: TestRunCreate,
    ) -> List[UUID]:
        if data.test_case_ids is not None and len(data.test_case_ids) > 0:
            return TestRunService._validate_case_ids_for_project(
                db, tenant_id, project_id, data.test_case_ids
            )
        if data.include_all_cases:
            rows = db.execute(
                text(
                    "SELECT tc.id, ws.is_terminal, ws.state_category, ws.rules FROM test_cases tc "
                    "JOIN workflow_states ws ON ws.id = tc.current_state_id "
                    "WHERE tc.tenant_id = :t AND tc.project_id = :p AND tc.is_deleted = false "
                    "ORDER BY tc.case_number ASC, tc.created_at ASC"
                ),
                {"t": str(tenant_id), "p": str(project_id)},
            ).fetchall()
            eligible: List[UUID] = []
            for tc_id, is_term, st_cat, st_rules in rows:
                rules = st_rules or {}
                if "allow_test_run" in rules and rules["allow_test_run"] is not None:
                    if bool(rules["allow_test_run"]):
                        eligible.append(tc_id)
                elif not is_term and st_cat != "CLOSED":
                    eligible.append(tc_id)
            return eligible
        return []

    @staticmethod
    def create_test_run(
        db: Session,
        data: TestRunCreate,
        current_user: User,
        tenant_id: UUID,
    ) -> TestRun:
        # 1. Resolve & validate project + get slug
        target_project_id = data.project_id
        allowed_projects = get_accessible_project_ids(db, current_user, tenant_id)
        if target_project_id is None:
            if allowed_projects is not None:
                if not allowed_projects:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="Access denied: You are not assigned to any active project.",
                    )
                proj_row = db.execute(
                    text(
                        "SELECT id FROM projects "
                        "WHERE tenant_id = :t AND is_active = true AND id = ANY(:pids) "
                        "ORDER BY created_at ASC LIMIT 1"
                    ),
                    {"t": str(tenant_id), "pids": [str(pid) for pid in allowed_projects]},
                ).fetchone()
            else:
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

        ensure_project_access(db, current_user, tenant_id, target_project_id)

        slug = TestRunService._get_project_slug(db, target_project_id, tenant_id)
        TestRunService._validate_scope_links(
            db, target_project_id, data.sprint_id, data.milestone_id, data.project_module_id
        )
        initial_case_ids = TestRunService._resolve_initial_case_ids(
            db, tenant_id, target_project_id, data
        )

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
            ensure_user_assigned_to_project(
                db, data.assigned_to_user_id, tenant_id, target_project_id,
                required_permissions=("admin", "test_runs:execute", "test:write"),
                job_label="execute test runs",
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
            project_module_id=data.project_module_id,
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
        created = TestRunRepository.create(db, run)
        if initial_case_ids:
            TestRunCaseRepository.replace_cases(
                db, created, initial_case_ids, added_by_user_id=current_user.id
            )
        return TestRunRepository.get_by_id(db, created.id, tenant_id=tenant_id) or created

    @staticmethod
    def get_test_run_by_id(
        db: Session,
        run_id: UUID,
        tenant_id: UUID,
        include_deleted: bool = False,
        current_user: Optional[User] = None,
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
        if current_user is not None:
            ensure_project_access(db, current_user, tenant_id, run.project_id)
        return run

    @staticmethod
    def list_test_runs(
        db: Session,
        tenant_id: UUID,
        project_id: Optional[UUID] = None,
        sprint_id: Optional[UUID] = None,
        milestone_id: Optional[UUID] = None,
        project_module_id: Optional[UUID] = None,
        current_state_id: Optional[UUID] = None,
        assigned_to_user_id: Optional[UUID] = None,
        search: Optional[str] = None,
        include_deleted: bool = False,
        limit: int = 50,
        offset: int = 0,
        current_user: Optional[User] = None,
    ) -> Tuple[List[TestRun], int]:
        allowed_project_ids = None
        if current_user is not None:
            allowed_project_ids = get_accessible_project_ids(db, current_user, tenant_id)
            if project_id is not None and allowed_project_ids is not None and project_id not in allowed_project_ids:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Access denied: You are not assigned to this project.",
                )
        return TestRunRepository.list_runs(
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
            allowed_project_ids=allowed_project_ids,
        )

    @staticmethod
    def update_test_run(
        db: Session,
        run_id: UUID,
        data: TestRunUpdate,
        current_user: User,
        tenant_id: UUID,
    ) -> TestRun:
        run = TestRunService.get_test_run_by_id(db, run_id, tenant_id=tenant_id, current_user=current_user)
        run_state = WorkflowStateRepository.get_by_id(db, run.current_state_id)
        if run_state:
            ensure_state_rule(
                run_state,
                "allow_edit",
                f"Cannot modify a {run_state.name} test run",
            )
        update_dict = data.model_dump(exclude_unset=True)
        if not update_dict:
            return run

        eff_sprint = update_dict["sprint_id"] if "sprint_id" in update_dict else run.sprint_id
        eff_milestone = update_dict["milestone_id"] if "milestone_id" in update_dict else run.milestone_id
        eff_module = update_dict["project_module_id"] if "project_module_id" in update_dict else run.project_module_id
        TestRunService._validate_scope_links(
            db, run.project_id, eff_sprint, eff_milestone, eff_module
        )

        # Assignee validation
        if "assigned_to_user_id" in update_dict and update_dict["assigned_to_user_id"]:
            ensure_user_assigned_to_project(
                db, update_dict["assigned_to_user_id"], tenant_id, run.project_id,
                required_permissions=("admin", "test_runs:execute", "test:write"),
                job_label="execute test runs",
            )

        updated = TestRunRepository.update(db, run, update_dict)
        return TestRunRepository.get_by_id(db, updated.id, tenant_id=tenant_id) or updated

    @staticmethod
    def list_run_cases(
        db: Session,
        run_id: UUID,
        tenant_id: UUID,
        current_user: Optional[User] = None,
    ) -> List[TestRunCase]:
        run = TestRunService.get_test_run_by_id(db, run_id, tenant_id=tenant_id, current_user=current_user)
        return TestRunCaseRepository.list_by_run(db, run.id, tenant_id)

    @staticmethod
    def update_run_cases(
        db: Session,
        run_id: UUID,
        test_case_ids: List[UUID],
        current_user: User,
        tenant_id: UUID,
    ) -> List[TestRunCase]:
        run = TestRunService.get_test_run_by_id(db, run_id, tenant_id=tenant_id, current_user=current_user)
        run_state = WorkflowStateRepository.get_by_id(db, run.current_state_id)
        if run_state:
            ensure_state_rule(
                run_state,
                "allow_case_changes",
                f"Cannot modify test cases of a {run_state.name} test run",
            )
        ordered_ids = TestRunService._validate_case_ids_for_project(
            db, tenant_id, run.project_id, test_case_ids
        )
        executed_rows = db.execute(
            text(
                "SELECT DISTINCT test_case_id FROM test_execution_results "
                "WHERE test_run_id = :r AND tenant_id = :t"
            ),
            {"r": str(run.id), "t": str(tenant_id)},
        ).fetchall()
        executed_ids = {row[0] for row in executed_rows}
        if not executed_ids.issubset(set(ordered_ids)):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot remove test cases that already have execution results",
            )
        return TestRunCaseRepository.replace_cases(
            db, run, ordered_ids, added_by_user_id=current_user.id
        )

    @staticmethod
    def transition_test_run(
        db: Session,
        run_id: UUID,
        data: TestRunTransitionRequest,
        current_user: User,
        tenant_id: UUID,
    ) -> TestRun:
        run = TestRunService.get_test_run_by_id(db, run_id, tenant_id=tenant_id, current_user=current_user)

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
        if not is_user_allowed_for_transition(current_user, trans):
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
            if any(r.approval_status != "APPROVED" for r in batch_rows):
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
        db.expire(run, ["current_state"])
        return run

    @staticmethod
    def soft_delete_test_run(
        db: Session, run_id: UUID, current_user: User, tenant_id: UUID
    ) -> None:
        run = TestRunService.get_test_run_by_id(db, run_id, tenant_id=tenant_id, current_user=current_user)
        TestRunRepository.soft_delete(db, run)

    @staticmethod
    def get_run_summary(
        db: Session, run_id: UUID, tenant_id: UUID, current_user: Optional[User] = None
    ) -> TestRunSummary:
        run = TestRunService.get_test_run_by_id(db, run_id, tenant_id=tenant_id, current_user=current_user)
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
        # 1. Validate the test run exists, belongs to this tenant, and can accept results
        run = TestRunService.get_test_run_by_id(db, test_run_id, tenant_id=tenant_id, current_user=current_user)
        run_state = WorkflowStateRepository.get_by_id(db, run.current_state_id)
        if run_state:
            ensure_state_rule(
                run_state,
                "allow_execution",
                f"Cannot record results on a {run_state.name} test run",
            )
        if run_state and run_state.state_category == "OPEN":
            outgoing = WorkflowTransitionRepository.get_valid_transitions(
                db, run.workflow_id, run.current_state_id
            )
            next_trans = next(
                (
                    t
                    for t in outgoing
                    if t.to_state
                    and t.to_state.state_category == "IN_PROGRESS"
                    and (t.to_state.name or "").strip().lower() != "paused"
                ),
                None,
            )
            if next_trans:
                run.current_state_id = next_trans.to_state_id
                if not run.actual_start_at:
                    run.actual_start_at = datetime.now(timezone.utc)
                db.flush()

        # 2. Validate test case exists in the same project + tenant and is runnable
        tc_row = db.execute(
            text(
                "SELECT tc.id, tc.project_id, tc.tenant_id, tc.case_key, ws.name, ws.is_terminal, ws.state_category, ws.rules "
                "FROM test_cases tc JOIN workflow_states ws ON ws.id = tc.current_state_id "
                "WHERE tc.id = :c AND tc.tenant_id = :t AND tc.project_id = :p AND tc.is_deleted = false"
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
        _, _, _, tc_key, tc_state_name, tc_term, tc_cat, tc_rules = tc_row
        tc_rules_dict = tc_rules or {}
        if "allow_test_run" in tc_rules_dict and tc_rules_dict["allow_test_run"] is not None:
            tc_runnable = bool(tc_rules_dict["allow_test_run"])
        else:
            tc_runnable = not (tc_term or tc_cat == "CLOSED")
        if not tc_runnable:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Test case {tc_key or ''} is in '{tc_state_name}' state and cannot be executed in a test run".strip(),
            )

        # Keep test_run_cases synchronized if this run already uses explicit case scoping
        has_scoped = db.execute(
            text(
                "SELECT 1 FROM test_run_cases WHERE test_run_id = :r AND tenant_id = :t LIMIT 1"
            ),
            {"r": str(test_run_id), "t": str(tenant_id)},
        ).fetchone()
        if has_scoped:
            TestRunCaseRepository.add_missing_case(
                db, run, data.test_case_id, added_by_user_id=current_user.id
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
        db: Session, result_id: UUID, tenant_id: UUID, current_user: Optional[User] = None
    ) -> TestExecutionResult:
        r = TestExecutionResultRepository.get_by_id(db, result_id, tenant_id=tenant_id)
        if not r:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Execution result {result_id} not found",
            )
        if current_user is not None:
            ensure_project_access(db, current_user, tenant_id, r.project_id)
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
        current_user: Optional[User] = None,
    ) -> Tuple[List[TestExecutionResult], int]:
        # Verify run exists
        TestRunService.get_test_run_by_id(db, test_run_id, tenant_id=tenant_id, current_user=current_user)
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
        result = TestExecutionResultService.get_result_by_id(db, result_id, tenant_id, current_user=current_user)
        run = TestRunRepository.get_by_id(db, result.test_run_id, tenant_id)
        if run and run.current_state_id:
            state = WorkflowStateRepository.get_by_id(db, run.current_state_id)
            if state and state.is_terminal:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Cannot update execution results on a completed/terminal test run.",
                )
        update_dict = data.model_dump(exclude_unset=True)
        if not update_dict:
            return result

        # Only the original executor or admins can update
        is_executor = str(result.executed_by_user_id) == str(current_user.id)
        is_admin = is_workspace_admin(current_user)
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
