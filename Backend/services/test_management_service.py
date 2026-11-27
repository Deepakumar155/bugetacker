from typing import Optional, List, Tuple, Dict, Any
from uuid import UUID
from fastapi import HTTPException, status
from sqlalchemy import text, or_, func
from sqlalchemy.orm import Session

from models.user import User
from models.test_management import TestSuite, TestCase, TestStep
from models.project import Project, Sprint, Milestone, ProjectModule
from models.master_data import MasterDataOption
from models.workflow import WorkflowApproval
from schemas.test_management import (
    TestSuiteCreate,
    TestSuiteUpdate,
    TestCaseCreate,
    TestCaseUpdate,
    TestCaseTransitionRequest,
    TestStepCreate,
    TestStepUpdate,
    TestStepReorderRequest,
)
from repositories.test_management_repository import (
    TestSuiteRepository,
    TestCaseRepository,
    TestStepRepository,
)
from repositories.workflow_repository import (
    WorkflowStateRepository,
    WorkflowTransitionRepository,
    WorkflowApprovalRepository,
)
from core.access_scope import ensure_project_access, get_accessible_project_ids
from services.workflow_service import WorkflowService, ensure_state_rule, is_user_allowed_for_transition
from services.master_data_service import (
    MasterDataService,
    FieldDefinitionService,
)


# ==========================================
# Test Suite Service
# ==========================================

class TestSuiteService:

    @staticmethod
    def create_suite(
        db: Session,
        data: TestSuiteCreate,
        current_user: User,
        tenant_id: UUID,
    ) -> TestSuite:
        # 1. Validate project belongs to tenant
        proj = db.execute(
            text("SELECT id FROM projects WHERE id = :p AND tenant_id = :t"),
            {"p": data.project_id, "t": tenant_id}
        ).fetchone()
        if not proj:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Project {data.project_id} not found in this tenant"
            )
        ensure_project_access(db, current_user, tenant_id, data.project_id)

        # 2. Validate parent suite if provided
        if data.parent_suite_id:
            parent = TestSuiteRepository.get_by_id(db, data.parent_suite_id, tenant_id=tenant_id)
            if not parent:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Parent test suite not found"
                )
            if parent.project_id != data.project_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Parent test suite must belong to the same project"
                )
            if parent.is_deleted:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Cannot add child suite to a deleted parent suite"
                )

        # 3. Sibling name collision check
        existing = (
            db.query(TestSuite)
            .filter(
                TestSuite.tenant_id == tenant_id,
                TestSuite.project_id == data.project_id,
                TestSuite.parent_suite_id == data.parent_suite_id,
                TestSuite.name == data.name,
                TestSuite.is_deleted.is_(False),
            )
            .first()
        )
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"A test suite named '{data.name}' already exists in this parent/project"
            )

        # 4. Instantiate and Persist
        suite = TestSuite(
            tenant_id=tenant_id,
            project_id=data.project_id,
            project_module_id=data.project_module_id,
            parent_suite_id=data.parent_suite_id,
            name=data.name,
            description=data.description,
            sort_order=data.sort_order,
            is_deleted=False,
        )
        return TestSuiteRepository.create(db, suite)

    @staticmethod
    def get_suite_by_id(
        db: Session,
        suite_id: UUID,
        tenant_id: UUID,
        include_deleted: bool = False,
        current_user: Optional[User] = None,
    ) -> TestSuite:
        suite = TestSuiteRepository.get_by_id(db, suite_id=suite_id, tenant_id=tenant_id)
        if not suite:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Test suite {suite_id} not found")
        if suite.is_deleted and not include_deleted:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Test suite {suite_id} has been deleted")
        if current_user is not None:
            ensure_project_access(db, current_user, tenant_id, suite.project_id)
        return suite

    @staticmethod
    def list_suites(
        db: Session,
        tenant_id: UUID,
        project_id: Optional[UUID] = None,
        parent_suite_id: Optional[UUID] = None,
        include_deleted: bool = False,
        current_user: Optional[User] = None,
    ) -> List[TestSuite]:
        allowed_project_ids = (
            get_accessible_project_ids(db, current_user, tenant_id)
            if current_user is not None
            else None
        )
        return TestSuiteRepository.list_suites(
            db=db,
            tenant_id=tenant_id,
            project_id=project_id,
            parent_suite_id=parent_suite_id,
            include_deleted=include_deleted,
            allowed_project_ids=allowed_project_ids,
        )

    @staticmethod
    def get_suite_tree(
        db: Session,
        tenant_id: UUID,
        project_id: UUID,
        current_user: Optional[User] = None,
    ) -> List[Dict[str, Any]]:
        if current_user is not None:
            ensure_project_access(db, current_user, tenant_id, project_id)
        suites = TestSuiteRepository.list_suites(
            db=db,
            tenant_id=tenant_id,
            project_id=project_id,
            include_deleted=False,
        )
        # Build dictionary tree
        suite_map = {}
        for s in suites:
            # count active test cases
            case_count = (
                db.query(TestCase)
                .filter(TestCase.test_suite_id == s.id, TestCase.tenant_id == tenant_id, TestCase.is_deleted.is_(False))
                .count()
            )
            suite_map[s.id] = {
                "id": s.id,
                "tenant_id": s.tenant_id,
                "project_id": s.project_id,
                "project_module_id": s.project_module_id,
                "parent_suite_id": s.parent_suite_id,
                "name": s.name,
                "description": s.description,
                "sort_order": s.sort_order,
                "is_deleted": s.is_deleted,
                "created_at": s.created_at,
                "updated_at": s.updated_at,
                "case_count": case_count,
                "sub_suites": [],
            }

        tree = []
        for s in suites:
            node = suite_map[s.id]
            if s.parent_suite_id and s.parent_suite_id in suite_map:
                suite_map[s.parent_suite_id]["sub_suites"].append(node)
            else:
                tree.append(node)
        return tree

    @staticmethod
    def update_suite(
        db: Session,
        suite_id: UUID,
        data: TestSuiteUpdate,
        current_user: User,
        tenant_id: UUID,
    ) -> TestSuite:
        suite = TestSuiteService.get_suite_by_id(db, suite_id, tenant_id=tenant_id, current_user=current_user)
        update_dict = data.model_dump(exclude_unset=True)
        if not update_dict:
            return suite

        # Parent suite validation and cycle check
        if "parent_suite_id" in update_dict:
            new_parent_id = update_dict["parent_suite_id"]
            if new_parent_id is not None:
                if new_parent_id == suite.id:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Test suite cannot be its own parent"
                    )
                parent = TestSuiteRepository.get_by_id(db, new_parent_id, tenant_id=tenant_id)
                if not parent:
                    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Parent test suite not found")
                if parent.project_id != suite.project_id:
                    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Parent test suite must belong to the same project")

                if TestSuiteRepository.check_cycle(db, suite.id, new_parent_id, tenant_id, suite.project_id):
                    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Hierarchy cycle detected: suite cannot be a child of its descendant")

        # Sibling name collision check
        new_name = update_dict.get("name", suite.name)
        new_parent = update_dict.get("parent_suite_id", suite.parent_suite_id)
        if new_name != suite.name or new_parent != suite.parent_suite_id:
            existing = (
                db.query(TestSuite)
                .filter(
                    TestSuite.tenant_id == tenant_id,
                    TestSuite.project_id == suite.project_id,
                    TestSuite.parent_suite_id == new_parent,
                    TestSuite.name == new_name,
                    TestSuite.id != suite.id,
                    TestSuite.is_deleted.is_(False),
                )
                .first()
            )
            if existing:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"A test suite named '{new_name}' already exists in this parent/project"
                )

        return TestSuiteRepository.update(db, suite, update_dict)

    @staticmethod
    def soft_delete_suite(
        db: Session,
        suite_id: UUID,
        current_user: User,
        tenant_id: UUID,
    ) -> None:
        suite = TestSuiteService.get_suite_by_id(db, suite_id, tenant_id=tenant_id, current_user=current_user)

        # Check for active child test cases
        active_cases = (
            db.query(TestCase)
            .filter(TestCase.test_suite_id == suite_id, TestCase.tenant_id == tenant_id, TestCase.is_deleted.is_(False))
            .count()
        )
        if active_cases > 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot delete test suite with {active_cases} active test cases. Move or delete them first."
            )

        # Check for active child suites
        active_children = (
            db.query(TestSuite)
            .filter(TestSuite.parent_suite_id == suite_id, TestSuite.tenant_id == tenant_id, TestSuite.is_deleted.is_(False))
            .count()
        )
        if active_children > 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot delete test suite with {active_children} active sub-suites. Delete or move them first."
            )

        TestSuiteRepository.soft_delete(db, suite)


# ==========================================
# Test Case Service
# ==========================================

class TestCaseService:

    @staticmethod
    def _validate_and_resolve_hierarchy(
        db: Session,
        project_id: UUID,
        sprint_id: Optional[UUID],
        milestone_id: Optional[UUID],
        project_module_id: Optional[UUID],
        enforce_when_configured: bool = True,
    ) -> Tuple[Optional[UUID], Optional[UUID], Optional[UUID]]:
        if sprint_id is not None and milestone_id is not None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A test case cannot belong to both a sprint and a milestone",
            )

        proj = db.query(Project).filter(Project.id == project_id).first()
        methodology_name = (proj.methodology.name if proj and proj.methodology else "").lower()
        is_waterfall = any(tok in methodology_name for tok in ("waterfall", "milestone", "phase"))

        if sprint_id is not None:
            sprint = db.query(Sprint).filter(Sprint.id == sprint_id, Sprint.project_id == project_id).first()
            if not sprint:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Selected sprint does not belong to this project",
                )
            if is_waterfall:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Sprints are not applicable for Waterfall projects; choose a milestone instead",
                )

        if milestone_id is not None:
            ms = db.query(Milestone).filter(Milestone.id == milestone_id, Milestone.project_id == project_id).first()
            if not ms:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Selected milestone does not belong to this project",
                )
            if proj and proj.methodology and not is_waterfall:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Milestones are not applicable for Agile projects; choose a sprint instead",
                )

        if project_module_id is not None:
            mod = db.query(ProjectModule).filter(
                ProjectModule.id == project_module_id,
                ProjectModule.project_id == project_id,
            ).first()
            if not mod:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Selected module does not belong to this project",
                )
            if mod.sprint_id is not None:
                if milestone_id is not None:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Selected module belongs to a sprint, not a milestone",
                    )
                if sprint_id is not None and mod.sprint_id != sprint_id:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Selected module does not belong to the selected sprint",
                    )
                if sprint_id is None:
                    if is_waterfall:
                        raise HTTPException(
                            status_code=status.HTTP_400_BAD_REQUEST,
                            detail="Selected module belongs to a sprint, not applicable for Waterfall projects",
                        )
                    sprint_id = mod.sprint_id
            if mod.milestone_id is not None:
                if sprint_id is not None:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Selected module belongs to a milestone, not a sprint",
                    )
                if milestone_id is not None and mod.milestone_id != milestone_id:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Selected module does not belong to the selected milestone",
                    )
                if milestone_id is None:
                    if proj and proj.methodology and not is_waterfall:
                        raise HTTPException(
                            status_code=status.HTTP_400_BAD_REQUEST,
                            detail="Selected module belongs to a milestone, not applicable for Agile projects",
                        )
                    milestone_id = mod.milestone_id

        if enforce_when_configured:
            if is_waterfall:
                if milestone_id is None and db.query(Milestone.id).filter(Milestone.project_id == project_id).first():
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="A milestone is required for test cases in this project",
                    )
                if (
                    milestone_id is not None
                    and project_module_id is None
                    and db.query(ProjectModule.id)
                    .filter(ProjectModule.project_id == project_id, ProjectModule.milestone_id == milestone_id)
                    .first()
                ):
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="A module is required for test cases in this milestone",
                    )
            else:
                if sprint_id is None and db.query(Sprint.id).filter(Sprint.project_id == project_id).first():
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="A sprint is required for test cases in this project",
                    )
                if (
                    sprint_id is not None
                    and project_module_id is None
                    and db.query(ProjectModule.id)
                    .filter(ProjectModule.project_id == project_id, ProjectModule.sprint_id == sprint_id)
                    .first()
                ):
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="A module is required for test cases in this sprint",
                    )

        return sprint_id, milestone_id, project_module_id

    @staticmethod
    def create_test_case(
        db: Session,
        data: TestCaseCreate,
        current_user: User,
        tenant_id: UUID,
    ) -> TestCase:
        # 1. Resolve Suite & Project with flexible fallbacks
        target_suite_id = data.test_suite_id or getattr(data, 'suite_id', None)
        target_project_id = data.project_id

        suite = None
        if target_suite_id:
            suite = TestSuiteRepository.get_by_id(db, target_suite_id, tenant_id=tenant_id)
            if suite:
                if target_project_id and suite.project_id != target_project_id:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Selected test suite does not belong to the selected project",
                    )
                if not target_project_id:
                    target_project_id = suite.project_id

        if not target_project_id:
            allowed_projects = get_accessible_project_ids(db, current_user, tenant_id)
            if allowed_projects is not None:
                if not allowed_projects:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="Access denied: You are not assigned to any active project.",
                    )
                proj_row = (
                    db.query(Project.id)
                    .filter(
                        Project.tenant_id == tenant_id,
                        Project.is_active.is_(True),
                        Project.id.in_(allowed_projects),
                    )
                    .order_by(Project.created_at.asc())
                    .first()
                )
            else:
                proj_row = db.execute(
                    text("SELECT id FROM projects WHERE tenant_id = :t AND is_active = true ORDER BY created_at ASC LIMIT 1"),
                    {"t": tenant_id}
                ).fetchone()
            if proj_row:
                target_project_id = proj_row[0]
            else:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No active project found for this tenant")

        ensure_project_access(db, current_user, tenant_id, target_project_id)

        if not suite:
            suite = (
                db.query(TestSuite)
                .filter(TestSuite.project_id == target_project_id, TestSuite.tenant_id == tenant_id, TestSuite.is_deleted.is_(False))
                .first()
            )
            if not suite:
                suite = TestSuite(
                    tenant_id=tenant_id,
                    project_id=target_project_id,
                    name="General Test Suite",
                    description="Default test suite",
                    sort_order=0,
                    is_deleted=False,
                )
                db.add(suite)
                db.flush()
            target_suite_id = suite.id
        else:
            target_suite_id = suite.id
            if suite.project_id != target_project_id:
                target_project_id = suite.project_id

        if suite.is_deleted:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot create test case in a deleted test suite")

        resolved_sprint_id, resolved_milestone_id, resolved_module_id = TestCaseService._validate_and_resolve_hierarchy(
            db=db,
            project_id=target_project_id,
            sprint_id=data.sprint_id,
            milestone_id=data.milestone_id,
            project_module_id=data.project_module_id,
            enforce_when_configured=True,
        )

        # 2. Resolve & Validate Priority
        target_priority_id = data.priority_id
        if not target_priority_id:
            p_query = db.query(MasterDataOption).filter(
                MasterDataOption.category == "PRIORITY",
                MasterDataOption.is_active.is_(True),
                or_(MasterDataOption.tenant_id == tenant_id, MasterDataOption.tenant_id.is_(None)),
            )
            if data.priority:
                p_match = p_query.filter(
                    or_(
                        func.lower(MasterDataOption.display_name) == data.priority.lower(),
                        func.lower(MasterDataOption.code) == data.priority.lower(),
                    )
                ).first()
                if p_match:
                    target_priority_id = p_match.id
            if not target_priority_id:
                first_p = p_query.first()
                if first_p:
                    target_priority_id = first_p.id
                else:
                    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No active priority options found")

        # 3. Resolve & Validate Execution Type
        target_execution_type_id = data.execution_type_id
        if not target_execution_type_id:
            t_query = db.query(MasterDataOption).filter(
                MasterDataOption.category == "EXECUTION_TYPE",
                MasterDataOption.is_active.is_(True),
                or_(MasterDataOption.tenant_id == tenant_id, MasterDataOption.tenant_id.is_(None)),
            )
            if data.test_type:
                t_match = t_query.filter(
                    or_(
                        func.lower(MasterDataOption.display_name) == data.test_type.lower(),
                        func.lower(MasterDataOption.code) == data.test_type.lower(),
                    )
                ).first()
                if t_match:
                    target_execution_type_id = t_match.id
            if not target_execution_type_id:
                first_t = t_query.first()
                if first_t:
                    target_execution_type_id = first_t.id
                else:
                    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No active execution type options found")

        # Master Data Scope Validation
        def _validate_mdo(opt_id: UUID, expected_category: str, field_name: str):
            opt = MasterDataService.get_option_by_id(db, opt_id)
            if not opt:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"{field_name} option not found")
            if opt.category != expected_category:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Option is not of category {expected_category}")
            if opt.tenant_id is not None and opt.tenant_id != tenant_id:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Master data option belongs to another tenant")
            if not opt.is_active:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"{field_name} option is inactive")
            return opt

        _validate_mdo(target_priority_id, "PRIORITY", "priority")
        _validate_mdo(target_execution_type_id, "EXECUTION_TYPE", "execution_type")

        # 4. Custom Field Validation
        if data.custom_field_values:
            FieldDefinitionService.validate_custom_field_values(
                db=db,
                entity_type="TEST_CASE",
                tenant_id=tenant_id,
                project_id=target_project_id,
                values=data.custom_field_values,
            )

        # 5. Workflow & State Resolution
        if data.workflow_id:
            wf = WorkflowService.get_workflow_by_id(db, data.workflow_id)
            if not wf.is_active:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Assigned workflow is inactive")
            if wf.entity_type != "TEST_CASE":
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Workflow is for '{wf.entity_type}', but test case requires 'TEST_CASE'"
                )
            if wf.tenant_id is not None and wf.tenant_id != tenant_id:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Workflow belongs to another tenant")
        else:
            wf = WorkflowService.resolve_workflow(
                db=db,
                entity_type="TEST_CASE",
                tenant_id=tenant_id,
                project_id=target_project_id,
            )

        # Initial state
        if data.current_state_id:
            state = WorkflowStateRepository.get_by_id(db, data.current_state_id)
            if not state or state.workflow_id != wf.id:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current state does not belong to workflow")
        else:
            init_state = WorkflowStateRepository.get_initial_state(db, wf.id)
            if not init_state:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Workflow has no initial state")
            state = init_state

        # 6. Allocate Monotonic Number and Key
        next_num, case_key = TestCaseRepository.allocate_next_number_and_key(
            db=db,
            tenant_id=tenant_id,
            project_id=target_project_id,
        )

        # 7. Persist Test Case
        cfv = dict(data.custom_field_values or {})
        if getattr(data, 'description', None):
            cfv['description'] = data.description
        if getattr(data, 'expected_results', None):
            cfv['expected_results'] = data.expected_results

        test_case = TestCase(
            tenant_id=tenant_id,
            project_id=target_project_id,
            test_suite_id=target_suite_id,
            sprint_id=resolved_sprint_id,
            milestone_id=resolved_milestone_id,
            project_module_id=resolved_module_id,
            case_key=case_key,
            case_number=next_num,
            title=data.title,
            preconditions=data.preconditions,
            priority_id=target_priority_id,
            execution_type_id=target_execution_type_id,
            workflow_id=wf.id,
            current_state_id=state.id,
            estimated_duration_sec=data.estimated_duration_sec,
            custom_field_values=cfv,
            is_active=data.is_active,
            is_deleted=False,
            created_by_user_id=current_user.id,
        )
        created_case = TestCaseRepository.create(db, test_case)

        # 8. Create Steps if provided
        if data.steps:
            for idx, s in enumerate(data.steps):
                step_num = s.step_number if s.step_number is not None else (idx + 1)
                exp_res = s.expected_result or "Passed as expected"
                step = TestStep(
                    tenant_id=tenant_id,
                    test_case_id=created_case.id,
                    step_number=step_num,
                    action=s.action,
                    expected_result=exp_res,
                    test_data=s.test_data,
                )
                TestStepRepository.create(db, step)

        return created_case

    @staticmethod
    def get_test_case_by_id(
        db: Session,
        case_id: UUID,
        tenant_id: UUID,
        include_deleted: bool = False,
        current_user: Optional[User] = None,
    ) -> TestCase:
        case = TestCaseRepository.get_by_id(db, case_id=case_id, tenant_id=tenant_id)
        if not case:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Test case {case_id} not found")
        if case.is_deleted and not include_deleted:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Test case {case_id} has been deleted")
        if current_user is not None:
            ensure_project_access(db, current_user, tenant_id, case.project_id)
        return case

    @staticmethod
    def list_test_cases(
        db: Session,
        tenant_id: UUID,
        project_id: Optional[UUID] = None,
        test_suite_id: Optional[UUID] = None,
        sprint_id: Optional[UUID] = None,
        milestone_id: Optional[UUID] = None,
        project_module_id: Optional[UUID] = None,
        priority_id: Optional[UUID] = None,
        execution_type_id: Optional[UUID] = None,
        current_state_id: Optional[UUID] = None,
        is_active: Optional[bool] = None,
        search: Optional[str] = None,
        include_deleted: bool = False,
        limit: int = 50,
        offset: int = 0,
        current_user: Optional[User] = None,
    ) -> Tuple[List[TestCase], int]:
        allowed_project_ids = (
            get_accessible_project_ids(db, current_user, tenant_id)
            if current_user is not None
            else None
        )
        return TestCaseRepository.list_cases(
            db=db,
            tenant_id=tenant_id,
            project_id=project_id,
            test_suite_id=test_suite_id,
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
            allowed_project_ids=allowed_project_ids,
        )

    @staticmethod
    def _ensure_test_case_editable(db: Session, case: TestCase) -> None:
        state = WorkflowStateRepository.get_by_id(db, case.current_state_id)
        if not state:
            return
        ensure_state_rule(
            state,
            "allow_edit",
            f"Test cases in '{state.name}' state are read-only.",
        )
        if state.state_category == "RESOLVED" and (getattr(state, "rules", None) or {}).get("allow_edit") is not True:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Approved test cases are locked to preserve review integrity. Deprecate and reactivate to revise.",
            )

    @staticmethod
    def update_test_case(
        db: Session,
        case_id: UUID,
        data: TestCaseUpdate,
        current_user: User,
        tenant_id: UUID,
    ) -> TestCase:
        case = TestCaseService.get_test_case_by_id(db, case_id, tenant_id=tenant_id, current_user=current_user)
        TestCaseService._ensure_test_case_editable(db, case)
        update_dict = data.model_dump(exclude_unset=True)
        if not update_dict:
            return case

        if "suite_id" in update_dict:
            suite_alias = update_dict.pop("suite_id")
            if "test_suite_id" not in update_dict and suite_alias is not None:
                update_dict["test_suite_id"] = suite_alias

        # Validate suite change
        if "test_suite_id" in update_dict and update_dict["test_suite_id"] != case.test_suite_id:
            suite = TestSuiteRepository.get_by_id(db, update_dict["test_suite_id"], tenant_id=tenant_id)
            if not suite:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target test suite not found")
            if suite.project_id != case.project_id:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Test suite must belong to the same project")
            if suite.is_deleted:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot move test case to deleted test suite")

        # Validate sprint / milestone / module hierarchy changes
        if any(k in update_dict for k in ("sprint_id", "milestone_id", "project_module_id")):
            new_sprint_id = update_dict["sprint_id"] if "sprint_id" in update_dict else case.sprint_id
            new_milestone_id = update_dict["milestone_id"] if "milestone_id" in update_dict else case.milestone_id
            new_module_id = update_dict["project_module_id"] if "project_module_id" in update_dict else case.project_module_id

            if "sprint_id" in update_dict and update_dict["sprint_id"] is not None and "milestone_id" not in update_dict:
                new_milestone_id = None
            if "milestone_id" in update_dict and update_dict["milestone_id"] is not None and "sprint_id" not in update_dict:
                new_sprint_id = None

            resolved_sprint_id, resolved_milestone_id, resolved_module_id = TestCaseService._validate_and_resolve_hierarchy(
                db=db,
                project_id=case.project_id,
                sprint_id=new_sprint_id,
                milestone_id=new_milestone_id,
                project_module_id=new_module_id,
                enforce_when_configured=True,
            )
            update_dict["sprint_id"] = resolved_sprint_id
            update_dict["milestone_id"] = resolved_milestone_id
            update_dict["project_module_id"] = resolved_module_id

        # Validate priority change
        if "priority_id" in update_dict and update_dict["priority_id"] != case.priority_id:
            p = MasterDataService.get_option_by_id(db, update_dict["priority_id"])
            if not p:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Priority option not found")
            if p.category != "PRIORITY":
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Option is not of category PRIORITY")
            if p.tenant_id is not None and p.tenant_id != tenant_id:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Master data option belongs to another tenant")

        # Validate execution_type change
        if "execution_type_id" in update_dict and update_dict["execution_type_id"] != case.execution_type_id:
            et = MasterDataService.get_option_by_id(db, update_dict["execution_type_id"])
            if not et:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Execution type option not found")
            if et.category != "EXECUTION_TYPE":
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Option is not of category EXECUTION_TYPE")
            if et.tenant_id is not None and et.tenant_id != tenant_id:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Master data option belongs to another tenant")

        # Validate custom fields
        if "custom_field_values" in update_dict and update_dict["custom_field_values"]:
            merged_cf = dict(case.custom_field_values)
            merged_cf.update(update_dict["custom_field_values"])
            FieldDefinitionService.validate_custom_field_values(
                db=db,
                entity_type="TEST_CASE",
                tenant_id=tenant_id,
                project_id=case.project_id,
                values=merged_cf,
            )
            update_dict["custom_field_values"] = merged_cf

        return TestCaseRepository.update(db, case, update_dict)

    @staticmethod
    def transition_test_case(
        db: Session,
        case_id: UUID,
        data: TestCaseTransitionRequest,
        current_user: User,
        tenant_id: UUID,
    ) -> TestCase:
        case = TestCaseService.get_test_case_by_id(db, case_id, tenant_id=tenant_id, current_user=current_user)
        trans = WorkflowTransitionRepository.get_by_id(db, data.transition_id)
        if not trans:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transition not found")
        if trans.workflow_id != case.workflow_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Transition does not belong to test case's workflow")
        if trans.from_state_id != case.current_state_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Transition cannot be executed from current state")

        # Check allowed roles
        if not is_user_allowed_for_transition(current_user, trans):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Role not authorized to execute this transition")

        if trans.requires_approval:
            batches = (
                db.query(WorkflowApproval)
                .filter(
                    WorkflowApproval.test_run_id.is_(None),
                    WorkflowApproval.issue_id.is_(None),
                    WorkflowApproval.transition_id == trans.id,
                )
                .order_by(WorkflowApproval.created_at.desc())
                .all()
            )
            if not batches or any(r.approval_status != "APPROVED" for r in WorkflowApprovalRepository.get_batch(db, batches[0].approval_batch_id)):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="This transition requires completed approval before executing.",
                )

        # Check required fields if configured on transition
        if trans.required_fields:
            provided = dict(case.custom_field_values or {})
            if data.required_field_values:
                provided.update(data.required_field_values)
            missing = [f for f in trans.required_fields if f not in provided or provided[f] in (None, "", [])]
            if missing:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Missing required fields for transition: {', '.join(missing)}",
                )

        case.current_state_id = trans.to_state_id
        if data.required_field_values:
            merged = dict(case.custom_field_values)
            merged.update(data.required_field_values)
            case.custom_field_values = merged

        db.commit()
        db.refresh(case)
        db.expire(case, ["current_state"])
        return case

    @staticmethod
    def soft_delete_test_case(
        db: Session,
        case_id: UUID,
        current_user: User,
        tenant_id: UUID,
    ) -> None:
        case = TestCaseService.get_test_case_by_id(db, case_id, tenant_id=tenant_id, current_user=current_user)
        TestCaseRepository.soft_delete(db, case)


# ==========================================
# Test Step Service
# ==========================================

class TestStepService:

    @staticmethod
    def add_step(
        db: Session,
        test_case_id: UUID,
        data: TestStepCreate,
        current_user: User,
        tenant_id: UUID,
    ) -> TestStep:
        # Validate test case belongs to tenant & is editable
        case = TestCaseService.get_test_case_by_id(db, test_case_id, tenant_id=tenant_id, current_user=current_user)
        TestCaseService._ensure_test_case_editable(db, case)

        # Check step number uniqueness or auto-allocate
        existing = (
            db.query(TestStep)
            .filter(TestStep.test_case_id == test_case_id, TestStep.step_number == data.step_number)
            .first()
        )
        step_number = data.step_number
        if existing:
            step_number = TestStepRepository.get_next_step_number(db, test_case_id)

        step = TestStep(
            tenant_id=tenant_id,
            test_case_id=test_case_id,
            step_number=step_number,
            action=data.action,
            expected_result=data.expected_result,
            test_data=data.test_data,
        )
        return TestStepRepository.create(db, step)

    @staticmethod
    def get_step_by_id(
        db: Session,
        step_id: UUID,
        tenant_id: UUID,
    ) -> TestStep:
        step = TestStepRepository.get_by_id(db, step_id, tenant_id=tenant_id)
        if not step:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Test step {step_id} not found")
        return step

    @staticmethod
    def list_steps(
        db: Session,
        test_case_id: UUID,
        tenant_id: UUID,
        current_user: Optional[User] = None,
    ) -> List[TestStep]:
        # Validate test case
        TestCaseService.get_test_case_by_id(db, test_case_id, tenant_id=tenant_id, current_user=current_user)
        return TestStepRepository.list_by_case(db, test_case_id, tenant_id=tenant_id)

    @staticmethod
    def update_step(
        db: Session,
        step_id: UUID,
        data: TestStepUpdate,
        current_user: User,
        tenant_id: UUID,
    ) -> TestStep:
        step = TestStepService.get_step_by_id(db, step_id, tenant_id=tenant_id)
        case = TestCaseService.get_test_case_by_id(db, step.test_case_id, tenant_id=tenant_id, current_user=current_user)
        TestCaseService._ensure_test_case_editable(db, case)
        update_dict = data.model_dump(exclude_unset=True)
        if not update_dict:
            return step

        # If step_number is being changed, check if target step_number is already occupied
        if "step_number" in update_dict and update_dict["step_number"] != step.step_number:
            new_num = update_dict["step_number"]
            target = (
                db.query(TestStep)
                .filter(TestStep.test_case_id == step.test_case_id, TestStep.step_number == new_num)
                .first()
            )
            if target:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Step number {new_num} already exists for this test case. Use reorder endpoint instead."
                )

        return TestStepRepository.update(db, step, update_dict)

    @staticmethod
    def delete_step(
        db: Session,
        step_id: UUID,
        current_user: User,
        tenant_id: UUID,
    ) -> None:
        step = TestStepService.get_step_by_id(db, step_id, tenant_id=tenant_id)
        case = TestCaseService.get_test_case_by_id(db, step.test_case_id, tenant_id=tenant_id, current_user=current_user)
        TestCaseService._ensure_test_case_editable(db, case)
        case_id = step.test_case_id
        TestStepRepository.delete(db, step)

        # Re-sequence remaining steps to maintain contiguous 1..N order
        remaining = TestStepRepository.list_by_case(db, case_id, tenant_id=tenant_id)
        order_list = [(s.id, idx + 1) for idx, s in enumerate(remaining)]
        if order_list:
            TestStepRepository.reorder_steps(db, case_id, tenant_id, order_list)

    @staticmethod
    def reorder_steps(
        db: Session,
        test_case_id: UUID,
        data: TestStepReorderRequest,
        current_user: User,
        tenant_id: UUID,
    ) -> List[TestStep]:
        # Validate test case & editability
        case = TestCaseService.get_test_case_by_id(db, test_case_id, tenant_id=tenant_id, current_user=current_user)
        TestCaseService._ensure_test_case_editable(db, case)

        existing_steps = TestStepRepository.list_by_case(db, test_case_id, tenant_id=tenant_id)
        existing_ids = {s.id for s in existing_steps}

        requested_ids = {item.step_id for item in data.steps}
        if requested_ids != existing_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Reorder request must include all steps belonging to the test case"
            )

        new_numbers = [item.new_step_number for item in data.steps]
        if len(new_numbers) != len(set(new_numbers)):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Step numbers in reorder request must be distinct")

        order_list = [(item.step_id, item.new_step_number) for item in data.steps]
        return TestStepRepository.reorder_steps(db, test_case_id, tenant_id, order_list)
