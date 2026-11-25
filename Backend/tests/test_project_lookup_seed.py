import uuid
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.main import app
from core.database import engine, get_db
from core.dependencies import get_current_tenant_id, get_current_user
from models.project import ProjectMethodology, ProjectPriority, ProjectStatus, ProjectType
from models.role import Role
from models.tenant import Tenant
from models.user import User
from scripts.seed_baseline_data import ensure_default_project_lookups


def _isolated_pg_session():
    connection = engine.connect()
    outer_tx = connection.begin()
    db = Session(bind=connection, join_transaction_mode="create_savepoint")
    return connection, outer_tx, db


def test_ensure_default_project_lookups_seeds_and_is_idempotent():
    connection, outer_tx, db = _isolated_pg_session()
    try:
        # Simulate missing/deactivated methodologies without violating project FK RESTRICT
        db.query(ProjectMethodology).update({"is_active": False}, synchronize_session=False)
        # Rename existing defaults inside transaction so missing-insert branch also executes
        for idx, row in enumerate(
            db.query(ProjectMethodology).filter(ProjectMethodology.tenant_id.is_(None)).all()
        ):
            row.name = f"Archived Legacy {idx}"
        db.flush()

        assert (
            db.query(ProjectMethodology)
            .filter(ProjectMethodology.is_active.is_(True))
            .count()
            == 0
        )

        changed_first = ensure_default_project_lookups(db)
        assert changed_first is True

        active_names = {
            r.name
            for r in db.query(ProjectMethodology)
            .filter(ProjectMethodology.tenant_id.is_(None), ProjectMethodology.is_active.is_(True))
            .all()
        }
        assert "Agile (epics/sprints)" in active_names
        assert "Waterfall (phases/milestones)" in active_names

        count_after_first = db.query(ProjectMethodology).count()
        changed_second = ensure_default_project_lookups(db)
        assert changed_second is False
        assert db.query(ProjectMethodology).count() == count_after_first
    finally:
        db.close()
        outer_tx.rollback()
        connection.close()


def test_meta_options_endpoint_self_heals_empty_lookups():
    connection, outer_tx, db = _isolated_pg_session()
    try:
        tenant_id = uuid.uuid4()
        tenant = Tenant(
            id=tenant_id,
            tenant_name=f"Seed Test Tenant {tenant_id.hex[:6]}",
            slug=f"seed-test-{tenant_id.hex[:6]}",
            is_active=True,
        )
        role_id = uuid.uuid4()
        role = Role(
            id=role_id,
            role_name="Admin",
            tenant_id=tenant_id,
            permissions={"admin": True},
            is_active=True,
        )
        user = User(
            id=uuid.uuid4(),
            tenant_id=tenant_id,
            role_id=role_id,
            email=f"seed-{tenant_id.hex[:6]}@example.com",
            password_hash="hashed",
            first_name="Seed",
            last_name="Tester",
            is_active=True,
        )
        db.add_all([tenant, role, user])
        db.flush()

        # Simulate empty active lookups across all 4 tables
        for model in (ProjectMethodology, ProjectStatus, ProjectPriority, ProjectType):
            db.query(model).update({"is_active": False}, synchronize_session=False)
        db.flush()

        app.dependency_overrides[get_db] = lambda: db
        app.dependency_overrides[get_current_user] = lambda: user
        app.dependency_overrides[get_current_tenant_id] = lambda: tenant_id

        client = TestClient(app, raise_server_exceptions=True)
        resp = client.get("/api/v1/projects/meta/options")
        assert resp.status_code == 200
        body = resp.json()

        methodology_names = {m["name"] for m in body["methodologies"]}
        assert "Agile (epics/sprints)" in methodology_names
        assert "Waterfall (phases/milestones)" in methodology_names
        assert len(body["statuses"]) >= 1
        assert len(body["priorities"]) >= 1
        assert len(body["types"]) >= 1
    finally:
        app.dependency_overrides.clear()
        db.close()
        outer_tx.rollback()
        connection.close()
