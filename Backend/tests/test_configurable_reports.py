"""
Integration tests for Configurable Multi-Report Builder, X vs Y Comparisons, Scheduled Auto-Generation, and PDF Export.
"""
from datetime import datetime, timedelta, timezone
import uuid
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.main import app
from core.database import SessionLocal
from core.dependencies import get_current_user, get_current_tenant_id
from models.report import GeneratedReport, ReportConfig
from models.role import Role
from models.tenant import Tenant
from models.user import User
import services.report_service as report_service_mod
from services.report_service import ReportService


@pytest.fixture(scope="module")
def db_session():
    db = SessionLocal()
    yield db
    db.close()


@pytest.fixture(scope="module")
def report_ctx(db_session: Session):
    ReportConfig.__table__.create(bind=db_session.get_bind(), checkfirst=True)
    GeneratedReport.__table__.create(bind=db_session.get_bind(), checkfirst=True)

    tenant = Tenant(
        id=uuid.uuid4(),
        tenant_name="Report Test Tenant",
        slug=f"rpt-test-{uuid.uuid4().hex[:8]}",
        is_active=True,
    )
    db_session.add(tenant)
    db_session.commit()

    role = Role(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        role_name="Report Admin",
        permissions={"admin": True},
        is_active=True,
    )
    db_session.add(role)
    db_session.commit()

    user = User(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        email=f"rpt-admin-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy",
        first_name="Report",
        last_name="Admin",
        role_id=role.id,
        is_active=True,
        is_platform_admin=False,
    )
    db_session.add(user)
    db_session.commit()

    proj_id = uuid.uuid4()
    slug = f"RPT-{uuid.uuid4().hex[:5].upper()}"
    db_session.execute(
        text(
            "INSERT INTO projects (id, tenant_id, name, slug, description, settings, is_active, created_at, updated_at) "
            "VALUES (:id, :t, :name, :slug, 'Report Project', '{}'::jsonb, true, NOW(), NOW())"
        ),
        {"id": str(proj_id), "t": str(tenant.id), "name": f"Project {slug}", "slug": slug},
    )
    db_session.commit()

    yield {"tenant": tenant, "user": user, "role": role, "project_id": proj_id}

    db_session.rollback()
    db_session.query(GeneratedReport).filter(GeneratedReport.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.query(ReportConfig).filter(ReportConfig.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.execute(text("DELETE FROM projects WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.query(User).filter(User.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.query(Role).filter(Role.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.delete(tenant)
    db_session.commit()


def test_multi_report_config_generate_pdf_and_schedule(db_session: Session, report_ctx, monkeypatch):
    sent_emails = []

    def _fake_send_report_email(**kwargs):
        sent_emails.append(kwargs)
        return True

    monkeypatch.setattr(report_service_mod, "send_report_email", _fake_send_report_email)

    app.dependency_overrides[get_current_user] = lambda: report_ctx["user"]
    app.dependency_overrides[get_current_tenant_id] = lambda: report_ctx["tenant"].id

    try:
        client = TestClient(app)

        # 1. Create Report A (Bugs + Test Cases + X vs Y)
        res_a = client.post(
            "/api/v1/reports/configs",
            json={
                "name": "QA Bugs & Test Cases",
                "project_ids": [str(report_ctx["project_id"])],
                "included_sections": ["bugs_summary", "test_cases_summary"],
                "comparisons": ["bugs_created_vs_resolved", "test_pass_vs_fail"],
                "date_range_days": 7,
                "frequency": "MANUAL",
                "recipient_type": "NONE",
                "is_active": True,
            },
        )
        assert res_a.status_code == 201, res_a.text
        cfg_a = res_a.json()

        # 2. Create Report B (SLA + Timesheets + Previous Period + Project vs Project, scheduled DAILY to USER)
        res_b = client.post(
            "/api/v1/reports/configs",
            json={
                "name": "Daily SLA & Effort Digest",
                "project_ids": [],
                "included_sections": ["sla_compliance", "timesheets"],
                "comparisons": ["previous_period", "project_vs_project"],
                "date_range_days": 30,
                "frequency": "DAILY",
                "schedule_time": "09:00",
                "recipient_type": "USER",
                "recipient_user_id": str(report_ctx["user"].id),
                "is_active": True,
            },
        )
        assert res_b.status_code == 201, res_b.text
        cfg_b = res_b.json()
        assert cfg_b["recipient_label"] == "Report Admin"

        # 3. List configs -> 2 independent reports exist
        list_res = client.get("/api/v1/reports/configs")
        assert list_res.status_code == 200
        assert len(list_res.json()) == 2

        # 4. Generate Report A manually -> verify only selected sections & comparisons
        gen_a = client.post(f"/api/v1/reports/configs/{cfg_a['id']}/generate")
        assert gen_a.status_code == 201, gen_a.text
        snap_a = gen_a.json()["snapshot_data"]
        assert set(snap_a["sections"].keys()) == {"bugs_summary", "test_cases_summary"}
        assert {c["key"] for c in snap_a["comparisons"]} == {"bugs_created_vs_resolved", "test_pass_vs_fail"}

        # 5. Export Report A as PDF
        pdf_res = client.get(f"/api/v1/reports/generated/{gen_a.json()['id']}/export?format=pdf")
        assert pdf_res.status_code == 200
        assert pdf_res.headers["content-type"] == "application/pdf"
        assert pdf_res.content.startswith(b"%PDF-")

        # 6. Trigger scheduled run for Report B by setting next_run_at in the past
        past = datetime.now(timezone.utc) - timedelta(minutes=5)
        db_session.execute(
            text("UPDATE report_configs SET next_run_at = :dt WHERE id = :id"),
            {"dt": past, "id": cfg_b["id"]},
        )
        db_session.commit()

        ran_count = ReportService.run_due_scheduled_reports(db_session, report_ctx["tenant"].id)
        assert ran_count == 1
        assert len(sent_emails) == 1
        assert sent_emails[0]["recipient_email"] == report_ctx["user"].email
        assert sent_emails[0]["pdf_bytes"].startswith(b"%PDF-")
    finally:
        app.dependency_overrides.clear()
