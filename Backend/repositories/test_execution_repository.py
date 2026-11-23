"""
Phase 6: Test Execution Repository
Handles data-access for test_runs and test_execution_results.
"""
import uuid
from typing import Optional, List, Tuple, Dict, Any

from sqlalchemy.orm import Session
from sqlalchemy import text, or_

from models.test_execution import TestRun, TestExecutionResult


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
        q = db.query(TestRun).filter(TestRun.id == run_id)
        if tenant_id:
            q = q.filter(TestRun.tenant_id == tenant_id)
        return q.first()

    @staticmethod
    def list_runs(
        db: Session,
        tenant_id: uuid.UUID,
        project_id: Optional[uuid.UUID] = None,
        current_state_id: Optional[uuid.UUID] = None,
        assigned_to_user_id: Optional[uuid.UUID] = None,
        search: Optional[str] = None,
        include_deleted: bool = False,
        limit: int = 50,
        offset: int = 0,
    ) -> Tuple[List[TestRun], int]:
        q = db.query(TestRun).filter(TestRun.tenant_id == tenant_id)
        if not include_deleted:
            q = q.filter(TestRun.is_deleted.is_(False))
        if project_id:
            q = q.filter(TestRun.project_id == project_id)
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
        items = q.order_by(TestRun.created_at.desc()).offset(offset).limit(limit).all()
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
        """
        rows = db.execute(
            text("""
                WITH latest AS (
                    SELECT DISTINCT ON (test_case_id)
                        test_case_id, execution_status_id
                    FROM test_execution_results
                    WHERE test_run_id = :r AND tenant_id = :t
                    ORDER BY test_case_id, attempt_number DESC
                )
                SELECT mdo.code, COUNT(*) as cnt
                FROM latest l
                JOIN master_data_options mdo ON mdo.id = l.execution_status_id
                GROUP BY mdo.code
            """),
            {"r": str(test_run_id), "t": str(tenant_id)},
        ).fetchall()

        summary: Dict[str, int] = {
            "passed": 0, "failed": 0, "blocked": 0,
            "skipped": 0, "untested": 0, "not_run": 0, "total": 0,
        }
        total = 0
        for row in rows:
            key = row[0].lower() if row[0] else "other"
            count = row[1]
            total += count
            if key in summary:
                summary[key] = count
        summary["total"] = total
        return summary
