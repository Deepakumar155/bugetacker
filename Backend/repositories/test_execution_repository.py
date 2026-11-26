"""
Phase 6: Test Execution Repository
Handles data-access for test_runs and test_execution_results.
"""
import uuid
from typing import Optional, List, Tuple, Dict, Any, Set
from uuid import UUID

from sqlalchemy.orm import Session, joinedload, selectinload
from sqlalchemy import text, or_

from models.test_execution import TestRun, TestRunCase, TestExecutionResult
from models.test_management import TestCase


class TestRunRepository:

    @staticmethod
    def allocate_next_number_and_key(db: Session, tenant_id: uuid.UUID, project_slug: str) -> Tuple[int, str]:
        """
        Advisory-locked monotonic run number allocation.
        Returns (run_number, run_key) e.g. (5, 'MYAPP-TR-5').
        """
        lock_key = hash(f"test_run_number:{tenant_id}") & 0x7FFFFFFF
        db.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": lock_key})
        result = db.execute(
            text(
                "SELECT COALESCE(MAX(run_number), 0) + 1 FROM test_runs "
                "WHERE tenant_id = :t"
            ),
            {"t": str(tenant_id)},
        ).scalar()
        run_number = result or 1
        run_key = f"{project_slug}-TR-{run_number}"
        return run_number, run_key

    @staticmethod
    def create(db: Session, run: TestRun) -> TestRun:
        try:
            db.add(run)
            db.commit()
            db.refresh(run)
            return run
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def get_by_id(
        db: Session,
        run_id: uuid.UUID,
        tenant_id: Optional[uuid.UUID] = None,
    ) -> Optional[TestRun]:
        q = (
            db.query(TestRun)
            .options(
                joinedload(TestRun.sprint),
                joinedload(TestRun.milestone),
                joinedload(TestRun.project_module),
                selectinload(TestRun.run_cases),
            )
            .filter(TestRun.id == run_id)
        )
        if tenant_id:
            q = q.filter(TestRun.tenant_id == tenant_id)
        return q.first()

    @staticmethod
    def list_runs(
        db: Session,
        tenant_id: uuid.UUID,
        project_id: Optional[uuid.UUID] = None,
        sprint_id: Optional[uuid.UUID] = None,
        milestone_id: Optional[uuid.UUID] = None,
        project_module_id: Optional[uuid.UUID] = None,
        current_state_id: Optional[uuid.UUID] = None,
        assigned_to_user_id: Optional[uuid.UUID] = None,
        search: Optional[str] = None,
        include_deleted: bool = False,
        limit: int = 50,
        offset: int = 0,
        allowed_project_ids: Optional[Set[UUID]] = None,
    ) -> Tuple[List[TestRun], int]:
        if allowed_project_ids is not None and not allowed_project_ids:
            return [], 0
        q = db.query(TestRun).filter(TestRun.tenant_id == tenant_id)
        if allowed_project_ids is not None:
            q = q.filter(TestRun.project_id.in_(allowed_project_ids))
        if not include_deleted:
            q = q.filter(TestRun.is_deleted.is_(False))
        if project_id:
            q = q.filter(TestRun.project_id == project_id)
        if sprint_id:
            q = q.filter(TestRun.sprint_id == sprint_id)
        if milestone_id:
            q = q.filter(TestRun.milestone_id == milestone_id)
        if project_module_id:
            q = q.filter(TestRun.project_module_id == project_module_id)
        if current_state_id:
            q = q.filter(TestRun.current_state_id == current_state_id)
        if assigned_to_user_id:
            q = q.filter(TestRun.assigned_to_user_id == assigned_to_user_id)
        if search:
            pattern = f"%{search}%"
            q = q.filter(
                or_(
                    TestRun.name.ilike(pattern),
                    TestRun.run_key.ilike(pattern),
                )
            )
        total = q.count()
        items = (
            q.options(
                joinedload(TestRun.sprint),
                joinedload(TestRun.milestone),
                joinedload(TestRun.project_module),
                selectinload(TestRun.run_cases),
            )
            .order_by(TestRun.created_at.desc())
            .offset(offset)
            .limit(limit)
            .all()
        )
        return items, total

    @staticmethod
    def update(db: Session, run: TestRun, update_dict: Dict[str, Any]) -> TestRun:
        try:
            for k, v in update_dict.items():
                if hasattr(run, k):
                    setattr(run, k, v)
            db.commit()
            db.refresh(run)
            return run
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def soft_delete(db: Session, run: TestRun) -> None:
        try:
            run.is_deleted = True
            db.commit()
        except Exception:
            db.rollback()
            raise


class TestRunCaseRepository:

    @staticmethod
    def list_by_run(
        db: Session,
        test_run_id: uuid.UUID,
        tenant_id: uuid.UUID,
    ) -> List[TestRunCase]:
        return (
            db.query(TestRunCase)
            .join(TestCase, TestCase.id == TestRunCase.test_case_id)
            .options(
                joinedload(TestRunCase.test_case).joinedload(TestCase.priority),
                joinedload(TestRunCase.test_case).joinedload(TestCase.execution_type),
                joinedload(TestRunCase.test_case).joinedload(TestCase.sprint),
                joinedload(TestRunCase.test_case).joinedload(TestCase.milestone),
                joinedload(TestRunCase.test_case).joinedload(TestCase.project_module),
            )
            .filter(
                TestRunCase.test_run_id == test_run_id,
                TestRunCase.tenant_id == tenant_id,
                TestCase.is_deleted.is_(False),
            )
            .order_by(TestRunCase.sort_order.asc(), TestRunCase.created_at.asc())
            .all()
        )

    @staticmethod
    def get_case_ids(
        db: Session,
        test_run_id: uuid.UUID,
        tenant_id: uuid.UUID,
    ) -> List[uuid.UUID]:
        rows = (
            db.query(TestRunCase.test_case_id)
            .join(TestCase, TestCase.id == TestRunCase.test_case_id)
            .filter(
                TestRunCase.test_run_id == test_run_id,
                TestRunCase.tenant_id == tenant_id,
                TestCase.is_deleted.is_(False),
            )
            .order_by(TestRunCase.sort_order.asc(), TestRunCase.created_at.asc())
            .all()
        )
        return [r[0] for r in rows]

    @staticmethod
    def add_missing_case(
        db: Session,
        run: TestRun,
        test_case_id: uuid.UUID,
        added_by_user_id: Optional[uuid.UUID] = None,
    ) -> None:
        exists = (
            db.query(TestRunCase.id)
            .filter(
                TestRunCase.test_run_id == run.id,
                TestRunCase.test_case_id == test_case_id,
            )
            .first()
        )
        if exists:
            return
        max_order = db.execute(
            text("SELECT COALESCE(MAX(sort_order), -1) FROM test_run_cases WHERE test_run_id = :r"),
            {"r": str(run.id)},
        ).scalar()
        row = TestRunCase(
            tenant_id=run.tenant_id,
            project_id=run.project_id,
            test_run_id=run.id,
            test_case_id=test_case_id,
            sort_order=(max_order if max_order is not None else -1) + 1,
            added_by_user_id=added_by_user_id,
        )
        db.add(row)
        db.commit()

    @staticmethod
    def replace_cases(
        db: Session,
        run: TestRun,
        case_ids: List[uuid.UUID],
        added_by_user_id: Optional[uuid.UUID] = None,
    ) -> List[TestRunCase]:
        ordered_ids = list(dict.fromkeys(case_ids))
        target_set = set(ordered_ids)
        try:
            existing_rows = (
                db.query(TestRunCase)
                .filter(
                    TestRunCase.test_run_id == run.id,
                    TestRunCase.tenant_id == run.tenant_id,
                )
                .all()
            )
            existing_map: Dict[uuid.UUID, TestRunCase] = {}
            for row in existing_rows:
                if row.test_case_id not in target_set:
                    db.delete(row)
                else:
                    existing_map[row.test_case_id] = row

            db.flush()

            for idx, cid in enumerate(ordered_ids):
                if cid in existing_map:
                    existing_map[cid].sort_order = idx
                else:
                    db.add(
                        TestRunCase(
                            tenant_id=run.tenant_id,
                            project_id=run.project_id,
                            test_run_id=run.id,
                            test_case_id=cid,
                            sort_order=idx,
                            added_by_user_id=added_by_user_id,
                        )
                    )

            db.commit()
            return TestRunCaseRepository.list_by_run(db, run.id, run.tenant_id)
        except Exception:
            db.rollback()
            raise


class TestExecutionResultRepository:

    @staticmethod
    def next_attempt_number(db: Session, test_run_id: uuid.UUID, test_case_id: uuid.UUID) -> int:
        result = db.execute(
            text(
                "SELECT COALESCE(MAX(attempt_number), 0) + 1 FROM test_execution_results "
                "WHERE test_run_id = :r AND test_case_id = :c"
            ),
            {"r": str(test_run_id), "c": str(test_case_id)},
        ).scalar()
        return result or 1

    @staticmethod
    def create(db: Session, result: TestExecutionResult) -> TestExecutionResult:
        try:
            db.add(result)
            db.commit()
            db.refresh(result)
            return result
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def get_by_id(
        db: Session,
        result_id: uuid.UUID,
        tenant_id: Optional[uuid.UUID] = None,
    ) -> Optional[TestExecutionResult]:
        q = db.query(TestExecutionResult).filter(TestExecutionResult.id == result_id)
        if tenant_id:
            q = q.filter(TestExecutionResult.tenant_id == tenant_id)
        return q.first()

    @staticmethod
    def list_by_run(
        db: Session,
        test_run_id: uuid.UUID,
        tenant_id: uuid.UUID,
        test_case_id: Optional[uuid.UUID] = None,
        execution_status_id: Optional[uuid.UUID] = None,
        limit: int = 100,
        offset: int = 0,
    ) -> Tuple[List[TestExecutionResult], int]:
        q = db.query(TestExecutionResult).filter(
            TestExecutionResult.test_run_id == test_run_id,
            TestExecutionResult.tenant_id == tenant_id,
        )
        if test_case_id:
            q = q.filter(TestExecutionResult.test_case_id == test_case_id)
        if execution_status_id:
            q = q.filter(TestExecutionResult.execution_status_id == execution_status_id)
        total = q.count()
        items = (
            q.order_by(
                TestExecutionResult.test_case_id,
                TestExecutionResult.attempt_number.asc(),
            )
            .offset(offset)
            .limit(limit)
            .all()
        )
        return items, total

    @staticmethod
    def list_by_case(
        db: Session, test_case_id: uuid.UUID, tenant_id: uuid.UUID
    ) -> List[TestExecutionResult]:
        return (
            db.query(TestExecutionResult)
            .filter(
                TestExecutionResult.test_case_id == test_case_id,
                TestExecutionResult.tenant_id == tenant_id,
            )
            .order_by(TestExecutionResult.attempt_number.asc())
            .all()
        )

    @staticmethod
    def update(
        db: Session, result: TestExecutionResult, update_dict: Dict[str, Any]
    ) -> TestExecutionResult:
        try:
            for k, v in update_dict.items():
                if hasattr(result, k):
                    setattr(result, k, v)
            db.commit()
            db.refresh(result)
            return result
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def get_run_summary(db: Session, test_run_id: uuid.UUID, tenant_id: uuid.UUID) -> Dict[str, int]:
        """
        Returns per-status counts for the LATEST attempt per test case in the run.
        If the run has explicit scoped cases in test_run_cases, unexecuted scoped cases
        are counted under `not_run` so progress reflects scoped coverage.
        """
        scoped_rows = db.execute(
            text("""
                SELECT trc.test_case_id
                FROM test_run_cases trc
                JOIN test_cases tc ON tc.id = trc.test_case_id
                WHERE trc.test_run_id = :r AND trc.tenant_id = :t AND tc.is_deleted = false
            """),
            {"r": str(test_run_id), "t": str(tenant_id)},
        ).fetchall()
        scoped_ids = {row[0] for row in scoped_rows}

        rows = db.execute(
            text("""
                WITH latest AS (
                    SELECT DISTINCT ON (test_case_id)
                        test_case_id, execution_status_id
                    FROM test_execution_results
                    WHERE test_run_id = :r AND tenant_id = :t
                    ORDER BY test_case_id, attempt_number DESC
                )
                SELECT l.test_case_id, mdo.code
                FROM latest l
                JOIN master_data_options mdo ON mdo.id = l.execution_status_id
            """),
            {"r": str(test_run_id), "t": str(tenant_id)},
        ).fetchall()

        summary: Dict[str, int] = {
            "passed": 0, "failed": 0, "blocked": 0,
            "skipped": 0, "untested": 0, "not_run": 0, "total": 0,
        }
        executed_ids = set()
        for row in rows:
            cid = row[0]
            key = row[1].lower() if row[1] else "other"
            executed_ids.add(cid)
            if key in summary:
                summary[key] += 1

        if scoped_ids:
            missing_not_run = len(scoped_ids - executed_ids)
            summary["not_run"] += missing_not_run
            summary["total"] = len(scoped_ids | executed_ids)
        else:
            summary["total"] = len(executed_ids)
        return summary
