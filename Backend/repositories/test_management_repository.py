from typing import Optional, List, Tuple, Dict, Any, Set
from uuid import UUID
from sqlalchemy import text, or_
from sqlalchemy.orm import Session

from models.test_management import TestSuite, TestCase, TestStep


class TestSuiteRepository:

    @staticmethod
    def create(db: Session, suite: TestSuite) -> TestSuite:
        try:
            db.add(suite)
            db.commit()
            db.refresh(suite)
            return suite
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def get_by_id(db: Session, suite_id: UUID, tenant_id: Optional[UUID] = None) -> Optional[TestSuite]:
        query = db.query(TestSuite).filter(TestSuite.id == suite_id)
        if tenant_id:
            query = query.filter(TestSuite.tenant_id == tenant_id)
        return query.first()

    @staticmethod
    def list_suites(
        db: Session,
        tenant_id: UUID,
        project_id: Optional[UUID] = None,
        parent_suite_id: Optional[UUID] = None,
        include_deleted: bool = False,
        allowed_project_ids: Optional[Set[UUID]] = None,
    ) -> List[TestSuite]:
        if allowed_project_ids is not None and not allowed_project_ids:
            return []
        query = db.query(TestSuite).filter(TestSuite.tenant_id == tenant_id)
        if allowed_project_ids is not None:
            query = query.filter(TestSuite.project_id.in_(allowed_project_ids))
        if not include_deleted:
            query = query.filter(TestSuite.is_deleted.is_(False))
        if project_id:
            query = query.filter(TestSuite.project_id == project_id)
        if parent_suite_id is not None:
            query = query.filter(TestSuite.parent_suite_id == parent_suite_id)
        return query.order_by(TestSuite.sort_order.asc(), TestSuite.name.asc()).all()

    @staticmethod
    def update(db: Session, suite: TestSuite, update_dict: Dict[str, Any]) -> TestSuite:
        try:
            for k, v in update_dict.items():
                if hasattr(suite, k):
                    setattr(suite, k, v)
            db.commit()
            db.refresh(suite)
            return suite
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def soft_delete(db: Session, suite: TestSuite) -> None:
        try:
            suite.is_deleted = True
            db.commit()
            db.refresh(suite)
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def check_cycle(db: Session, suite_id: UUID, new_parent_id: UUID, tenant_id: UUID, project_id: UUID) -> bool:
        """
        Returns True if setting new_parent_id as parent of suite_id would create a cycle.
        Uses recursive CTE with advisory lock.
        """
        db.execute(
            text("SELECT pg_advisory_xact_lock(hashtext(:t), hashtext(:p))"),
            {"t": f"ts_hierarchy:{str(tenant_id)}", "p": str(project_id)}
        )

        query = text("""
            WITH RECURSIVE ancestor_tree AS (
                SELECT id, parent_suite_id, 1 AS depth
                FROM test_suites
                WHERE id = :parent_id AND tenant_id = :t AND project_id = :p

                UNION ALL

                SELECT s.id, s.parent_suite_id, a.depth + 1
                FROM test_suites s
                INNER JOIN ancestor_tree a ON s.id = a.parent_suite_id
                WHERE a.depth <= 100 AND s.tenant_id = :t AND s.project_id = :p
            )
            SELECT bool_or(id = :suite_id) FROM ancestor_tree;
        """)
        res = db.execute(query, {
            "parent_id": str(new_parent_id),
            "suite_id": str(suite_id),
            "t": str(tenant_id),
            "p": str(project_id),
        }).scalar()
        return bool(res)


class TestCaseRepository:

    @staticmethod
    def allocate_next_number_and_key(db: Session, tenant_id: UUID, project_id: UUID) -> Tuple[int, str]:
        """
        Atomically allocates the next monotonic case number within the (tenant_id, project_id) namespace.
        """
        db.execute(
            text("SELECT pg_advisory_xact_lock(hashtext(:t), hashtext(:p))"),
            {"t": f"tc_number:{str(tenant_id)}", "p": str(project_id)}
        )

        next_num = db.execute(
            text("SELECT COALESCE(MAX(case_number), 0) + 1 FROM test_cases WHERE tenant_id = :t AND project_id = :p"),
            {"t": tenant_id, "p": project_id}
        ).scalar()

        proj_row = db.execute(
            text("SELECT slug FROM projects WHERE id = :p AND tenant_id = :t"),
            {"p": project_id, "t": tenant_id}
        ).fetchone()

        prefix = (proj_row[0].upper() if proj_row and proj_row[0] else "PROJ")
        case_key = f"{prefix}-TC-{next_num}"

        return next_num, case_key

    @staticmethod
    def create(db: Session, test_case: TestCase) -> TestCase:
        try:
            db.add(test_case)
            db.commit()
            db.refresh(test_case)
            return test_case
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def get_by_id(db: Session, case_id: UUID, tenant_id: Optional[UUID] = None) -> Optional[TestCase]:
        query = db.query(TestCase).filter(TestCase.id == case_id)
        if tenant_id:
            query = query.filter(TestCase.tenant_id == tenant_id)
        return query.first()

    @staticmethod
    def get_by_key(db: Session, case_key: str, tenant_id: UUID) -> Optional[TestCase]:
        return db.query(TestCase).filter(
            TestCase.case_key == case_key,
            TestCase.tenant_id == tenant_id
        ).first()

    @staticmethod
    def list_cases(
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
        allowed_project_ids: Optional[Set[UUID]] = None,
    ) -> Tuple[List[TestCase], int]:
        if allowed_project_ids is not None and not allowed_project_ids:
            return [], 0
        query = db.query(TestCase).filter(TestCase.tenant_id == tenant_id)
        if allowed_project_ids is not None:
            query = query.filter(TestCase.project_id.in_(allowed_project_ids))
        if not include_deleted:
            query = query.filter(TestCase.is_deleted.is_(False))
        if project_id:
            query = query.filter(TestCase.project_id == project_id)
        if test_suite_id:
            query = query.filter(TestCase.test_suite_id == test_suite_id)
        if sprint_id:
            query = query.filter(TestCase.sprint_id == sprint_id)
        if milestone_id:
            query = query.filter(TestCase.milestone_id == milestone_id)
        if project_module_id:
            query = query.filter(TestCase.project_module_id == project_module_id)
        if priority_id:
            query = query.filter(TestCase.priority_id == priority_id)
        if execution_type_id:
            query = query.filter(TestCase.execution_type_id == execution_type_id)
        if current_state_id:
            query = query.filter(TestCase.current_state_id == current_state_id)
        if is_active is not None:
            query = query.filter(TestCase.is_active == is_active)
        if search:
            search_pattern = f"%{search}%"
            query = query.filter(
                or_(
                    TestCase.title.ilike(search_pattern),
                    TestCase.preconditions.ilike(search_pattern),
                    TestCase.case_key.ilike(search_pattern)
                )
            )

        total = query.count()
        items = query.order_by(TestCase.created_at.desc()).offset(offset).limit(limit).all()
        return items, total

    @staticmethod
    def update(db: Session, test_case: TestCase, update_dict: Dict[str, Any]) -> TestCase:
        try:
            for k, v in update_dict.items():
                if hasattr(test_case, k):
                    setattr(test_case, k, v)
            db.commit()
            db.refresh(test_case)
            return test_case
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def soft_delete(db: Session, test_case: TestCase) -> None:
        try:
            test_case.is_deleted = True
            db.commit()
            db.refresh(test_case)
        except Exception:
            db.rollback()
            raise


class TestStepRepository:

    @staticmethod
    def create(db: Session, step: TestStep) -> TestStep:
        try:
            db.add(step)
            db.commit()
            db.refresh(step)
            return step
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def get_by_id(db: Session, step_id: UUID, tenant_id: Optional[UUID] = None) -> Optional[TestStep]:
        query = db.query(TestStep).filter(TestStep.id == step_id)
        if tenant_id:
            query = query.filter(TestStep.tenant_id == tenant_id)
        return query.first()

    @staticmethod
    def list_by_case(db: Session, test_case_id: UUID, tenant_id: UUID) -> List[TestStep]:
        return (
            db.query(TestStep)
            .filter(TestStep.test_case_id == test_case_id, TestStep.tenant_id == tenant_id)
            .order_by(TestStep.step_number.asc())
            .all()
        )

    @staticmethod
    def get_next_step_number(db: Session, test_case_id: UUID) -> int:
        max_num = db.execute(
            text("SELECT COALESCE(MAX(step_number), 0) FROM test_steps WHERE test_case_id = :c"),
            {"c": test_case_id}
        ).scalar()
        return (max_num or 0) + 1

    @staticmethod
    def update(db: Session, step: TestStep, update_dict: Dict[str, Any]) -> TestStep:
        try:
            for k, v in update_dict.items():
                if hasattr(step, k):
                    setattr(step, k, v)
            db.commit()
            db.refresh(step)
            return step
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def delete(db: Session, step: TestStep) -> None:
        try:
            db.delete(step)
            db.commit()
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def reorder_steps(db: Session, test_case_id: UUID, tenant_id: UUID, new_order: List[Tuple[UUID, int]]) -> List[TestStep]:
        """
        Reorders steps for a test case. Uses two-phase step numbering (negative temp numbers)
        to prevent uq_tstep_order unique constraint violations during swap.
        """
        try:
            # Phase 1: assign temporary large positive step numbers to satisfy step_number > 0 and avoid collision
            for idx, (step_id, _) in enumerate(new_order):
                db.execute(
                    text("UPDATE test_steps SET step_number = :temp WHERE id = :id AND tenant_id = :t"),
                    {"id": str(step_id), "temp": 1000000 + idx, "t": str(tenant_id)}
                )
            # Phase 2: assign target positive step numbers
            for step_id, new_num in new_order:
                db.execute(
                    text("UPDATE test_steps SET step_number = :num, updated_at = NOW() WHERE id = :id AND tenant_id = :t"),
                    {"id": str(step_id), "num": new_num, "t": str(tenant_id)}
                )
            db.commit()
            db.expire_all()
            return (
                db.query(TestStep)
                .filter(TestStep.test_case_id == test_case_id, TestStep.tenant_id == tenant_id)
                .order_by(TestStep.step_number.asc())
                .all()
            )
        except Exception:
            db.rollback()
            raise
