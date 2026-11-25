from sqlalchemy.orm import Session

from core.database import engine
from models.master_data import MasterDataOption
from models.plan import Plan
from models.workflow import Workflow
from scripts.seed_baseline_data import (
    DEFAULT_MASTER_DATA,
    ensure_default_master_data,
    ensure_default_plans,
    ensure_default_workflows,
)


def _isolated_pg_session():
    connection = engine.connect()
    outer_tx = connection.begin()
    db = Session(bind=connection, join_transaction_mode="create_savepoint")
    return connection, outer_tx, db


def test_ensure_default_master_data_seeds_and_is_idempotent():
    connection, outer_tx, db = _isolated_pg_session()
    try:
        db.query(MasterDataOption).filter(
            MasterDataOption.tenant_id.is_(None),
            MasterDataOption.project_id.is_(None),
        ).update({"is_active": False}, synchronize_session=False)
        for idx, row in enumerate(
            db.query(MasterDataOption)
            .filter(MasterDataOption.tenant_id.is_(None), MasterDataOption.project_id.is_(None))
            .all()
        ):
            row.code = f"LEGACY_{idx}"
        db.flush()

        changed_first = ensure_default_master_data(db)
        assert changed_first is True

        for category, items in DEFAULT_MASTER_DATA.items():
            active_codes = {
                r.code
                for r in db.query(MasterDataOption)
                .filter(
                    MasterDataOption.category == category,
                    MasterDataOption.tenant_id.is_(None),
                    MasterDataOption.project_id.is_(None),
                    MasterDataOption.is_active.is_(True),
                )
                .all()
            }
            for code, *_ in items:
                assert code in active_codes

        total_before = db.query(MasterDataOption).count()
        assert ensure_default_master_data(db) is False
        assert db.query(MasterDataOption).count() == total_before
    finally:
        db.close()
        outer_tx.rollback()
        connection.close()


def test_ensure_default_workflows_seeds_and_is_idempotent():
    connection, outer_tx, db = _isolated_pg_session()
    try:
        for idx, wf in enumerate(
            db.query(Workflow)
            .filter(Workflow.tenant_id.is_(None), Workflow.project_id.is_(None))
            .all()
        ):
            wf.is_active = False
            wf.is_default = False
            wf.name = f"Archived Legacy Workflow {idx}"
        db.flush()

        changed_first = ensure_default_workflows(db)
        assert changed_first is True

        seeded = (
            db.query(Workflow)
            .filter(
                Workflow.tenant_id.is_(None),
                Workflow.project_id.is_(None),
                Workflow.is_active.is_(True),
            )
            .all()
        )
        by_type = {wf.entity_type: wf for wf in seeded}
        assert set(by_type.keys()) >= {"ISSUE", "BUG", "TEST_CASE", "TEST_RUN"}
        for et in ("ISSUE", "BUG", "TEST_CASE", "TEST_RUN"):
            wf = by_type[et]
            assert len(wf.states) >= 4
            assert len(wf.transitions) >= 5
            assert any(s.is_initial for s in wf.states)

        count_before = db.query(Workflow).count()
        assert ensure_default_workflows(db) is False
        assert db.query(Workflow).count() == count_before
    finally:
        db.close()
        outer_tx.rollback()
        connection.close()


def test_ensure_default_plans_seeds_and_is_idempotent():
    connection, outer_tx, db = _isolated_pg_session()
    try:
        for idx, plan in enumerate(db.query(Plan).all()):
            plan.is_active = False
            plan.code = f"legacy_plan_{idx}"
        db.flush()

        assert ensure_default_plans(db) is True
        active_codes = {
            p.code for p in db.query(Plan).filter(Plan.is_active.is_(True)).all()
        }
        assert active_codes >= {"free", "starter", "business", "enterprise", "growth"}

        count_before = db.query(Plan).count()
        assert ensure_default_plans(db) is False
        assert db.query(Plan).count() == count_before
    finally:
        db.close()
        outer_tx.rollback()
        connection.close()
