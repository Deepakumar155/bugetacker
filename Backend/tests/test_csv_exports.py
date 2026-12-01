"""
Integration tests for CSV export endpoints: issues/bugs, test cases, and test runs.
"""
import csv
from io import StringIO
import uuid
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.main import app
from core.database import SessionLocal
from core.dependencies import get_current_user, get_current_tenant_id
from models.master_data import MasterDataOption
from models.role import Role
from models.tenant import Tenant
from models.test_execution import TestRun
from models.test_management import TestCase, TestSuite
from models.user import User
from models.workflow import Workflow


@pytest.fixture(scope="module")
def db_session():
    db = SessionLocal()
    yield db
    db.close()


@pytest.fixture(scope="module")
def csv_ctx(db_session: Session):
    tenant = Tenant(
        id=uuid.uuid4(),
        tenant_name="CSV Export Tenant",
        slug=f"csv-exp-{uuid.uuid4().hex[:8]}",
        is_active=True,
    )
    db_session.add(tenant)
    db_session.commit()

    role = Role(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        role_name="CSV Admin",
        permissions={"admin": True},
        is_active=True,
    )
    db_session.add(role)
    db_session.commit()

    user = User(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        email=f"csv-admin-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy",
        first_name="CSV",
        last_name="Tester",
        role_id=role.id,
        is_active=True,
        is_platform_admin=False,
    )
    db_session.add(user)
    db_session.commit()

    proj_id = uuid.uuid4()
    slug = f"CSV-{uuid.uuid4().hex[:5].upper()}"
    db_session.execute(
        text(
            "INSERT INTO projects (id, tenant_id, name, slug, description, settings, is_active, created_at, updated_at) "
            "VALUES (:id, :t, :name, :slug, 'CSV Project', '{}'::jsonb, true, NOW(), NOW())"
        ),
        {"id": str(proj_id), "t": str(tenant.id), "name": f"Project {slug}", "slug": slug},
    )

    it_opt = db_session.query(MasterDataOption).filter(MasterDataOption.category == "ISSUE_TYPE", MasterDataOption.tenant_id.is_(None)).first()
    pr_opt = db_session.query(MasterDataOption).filter(MasterDataOption.category == "PRIORITY", MasterDataOption.tenant_id.is_(None)).first()
    sev_opt = db_session.query(MasterDataOption).filter(MasterDataOption.category == "SEVERITY", MasterDataOption.tenant_id.is_(None)).first()
    exec_opt = db_session.query(MasterDataOption).filter(MasterDataOption.category == "EXECUTION_TYPE", MasterDataOption.tenant_id.is_(None)).first()

    bug_wf = db_session.query(Workflow).filter(Workflow.tenant_id.is_(None), Workflow.entity_type == "BUG", Workflow.is_active.is_(True)).first()
    tc_wf = db_session.query(Workflow).filter(Workflow.tenant_id.is_(None), Workflow.entity_type == "TEST_CASE", Workflow.is_active.is_(True)).first()
    tr_wf = db_session.query(Workflow).filter(Workflow.tenant_id.is_(None), Workflow.entity_type == "TEST_RUN", Workflow.is_active.is_(True)).first()

    bug_st = db_session.execute(text("SELECT id FROM workflow_states WHERE workflow_id = :w AND is_initial = TRUE LIMIT 1"), {"w": str(bug_wf.id)}).fetchone()[0]
    tc_st = db_session.execute(text("SELECT id FROM workflow_states WHERE workflow_id = :w AND is_initial = TRUE LIMIT 1"), {"w": str(tc_wf.id)}).fetchone()[0]
    tr_st = db_session.execute(text("SELECT id FROM workflow_states WHERE workflow_id = :w AND is_initial = TRUE LIMIT 1"), {"w": str(tr_wf.id)}).fetchone()[0]

    db_session.execute(
        text(
            "INSERT INTO issues (id, tenant_id, project_id, issue_key, issue_number, title, "
            "issue_category, issue_type_id, priority_id, severity_id, steps_to_reproduce, workflow_id, current_state_id, reporter_id) "
            "VALUES (:id, :t, :p, :key, 1, 'CSV Sample Bug', 'BUG', :it, :pr, :sev, '1. Step', :wf, :st, :rep)"
        ),
        {
            "id": str(uuid.uuid4()),
            "t": str(tenant.id),
            "p": str(proj_id),
            "key": f"{slug}-1",
            "it": str(it_opt.id),
            "pr": str(pr_opt.id),
            "sev": str(sev_opt.id),
            "wf": str(bug_wf.id),
            "st": str(bug_st),
            "rep": str(user.id),
        },
    )

    suite = TestSuite(id=uuid.uuid4(), tenant_id=tenant.id, project_id=proj_id, name="CSV Suite")
    db_session.add(suite)
    db_session.flush()

    tc = TestCase(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        project_id=proj_id,
        test_suite_id=suite.id,
        case_key=f"{slug}-TC-1",
        case_number=1,
        title="CSV Sample Test Case",
        priority_id=pr_opt.id,
        execution_type_id=exec_opt.id,
        workflow_id=tc_wf.id,
        current_state_id=tc_st,
        created_by_user_id=user.id,
    )
    db_session.add(tc)

    tr = TestRun(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        project_id=proj_id,
        run_key=f"{slug}-RUN-1",
        run_number=1,
        name="CSV Sample Run",
        environment="Staging",
        workflow_id=tr_wf.id,
        current_state_id=tr_st,
        created_by_user_id=user.id,
    )
    db_session.add(tr)
    db_session.commit()

    yield {"tenant": tenant, "user": user}

    db_session.rollback()
    db_session.query(TestRun).filter(TestRun.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.query(TestCase).filter(TestCase.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.query(TestSuite).filter(TestSuite.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.execute(text("DELETE FROM issues WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.execute(text("DELETE FROM projects WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.query(User).filter(User.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.query(Role).filter(Role.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.delete(tenant)
    db_session.commit()


def _parse_csv(text_body: str):
    cleaned = text_body.lstrip("\ufeff")
    return list(csv.reader(StringIO(cleaned)))


def test_csv_export_endpoints(csv_ctx):
    app.dependency_overrides[get_current_user] = lambda: csv_ctx["user"]
    app.dependency_overrides[get_current_tenant_id] = lambda: csv_ctx["tenant"].id
    try:
        client = TestClient(app)

        # 1. Issues & Bugs CSV
        r_iss = client.get("/api/v1/issues/export/csv")
        assert r_iss.status_code == 200, r_iss.text
        assert "text/csv" in r_iss.headers["content-type"]
        rows_iss = _parse_csv(r_iss.text)
        assert rows_iss[0][:4] == ["Key", "Category", "Title", "Status"]
        assert any("CSV Sample Bug" in row for row in rows_iss[1:])

        # 2. Test Cases CSV
        r_tc = client.get("/api/v1/test-cases/export/csv")
        assert r_tc.status_code == 200, r_tc.text
        assert "text/csv" in r_tc.headers["content-type"]
        rows_tc = _parse_csv(r_tc.text)
        assert rows_tc[0][:4] == ["Key", "Title", "Suite", "Priority"]
        assert any("CSV Sample Test Case" in row for row in rows_tc[1:])

        # 3. Test Runs CSV
        r_tr = client.get("/api/v1/test-runs/export/csv")
        assert r_tr.status_code == 200, r_tr.text
        assert "text/csv" in r_tr.headers["content-type"]
        rows_tr = _parse_csv(r_tr.text)
        assert rows_tr[0][:4] == ["Run Key", "Name", "Environment", "Status"]
        assert any("CSV Sample Run" in row for row in rows_tr[1:])
    finally:
        app.dependency_overrides.clear()
