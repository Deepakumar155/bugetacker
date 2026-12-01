"""
Integration tests for Priority-Based Bug SLA settings, live calculation, and escalation reporting.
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
from models.issue import Issue, IssueHistory
from models.master_data import MasterDataOption
from models.role import Role
from models.tenant import Tenant
from models.user import User
from models.workflow import Workflow
import services.sla_service as sla_service_mod


@pytest.fixture(scope="module")
def db_session():
    db = SessionLocal()
    yield db
    db.close()


@pytest.fixture(scope="module")
def sla_ctx(db_session: Session):
    tenant = Tenant(
        id=uuid.uuid4(),
        tenant_name="SLA Test Tenant",
        slug=f"sla-test-{uuid.uuid4().hex[:8]}",
        is_active=True,
    )
    db_session.add(tenant)
    db_session.commit()

    admin_role = Role(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        role_name="SLA Admin",
        permissions={"admin": True},
        is_active=True,
    )
    lead_role = Role(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        role_name="QA Lead",
        permissions={"issue:read": True},
        is_active=True,
    )
    db_session.add_all([admin_role, lead_role])
    db_session.commit()

    admin_user = User(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        email=f"sla-admin-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy",
        first_name="SLA",
        last_name="Admin",
        role_id=admin_role.id,
        is_active=True,
        is_platform_admin=False,
    )
    escalate_person = User(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        email=f"sla-person-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy",
        first_name="Priya",
        last_name="Manager",
        role_id=admin_role.id,
        is_active=True,
        is_platform_admin=False,
    )
    lead_user = User(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        email=f"sla-lead-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy",
        first_name="QA",
        last_name="Lead",
        role_id=lead_role.id,
        is_active=True,
        is_platform_admin=False,
    )
    db_session.add_all([admin_user, escalate_person, lead_user])
    db_session.commit()

    proj_id = uuid.uuid4()
    slug = f"SLA-{uuid.uuid4().hex[:5].upper()}"
    db_session.execute(
        text(
            "INSERT INTO projects (id, tenant_id, name, slug, description, settings, is_active, created_at, updated_at) "
            "VALUES (:id, :t, :name, :slug, 'SLA Project', '{}'::jsonb, true, NOW(), NOW())"
        ),
        {"id": str(proj_id), "t": str(tenant.id), "name": f"Project {slug}", "slug": slug},
    )
    db_session.commit()

    priorities = (
        db_session.query(MasterDataOption)
        .filter(
            MasterDataOption.category == "PRIORITY",
            MasterDataOption.tenant_id.is_(None),
            MasterDataOption.is_active.is_(True),
        )
        .order_by(MasterDataOption.sort_order.asc())
        .all()
    )
    bug_type = (
        db_session.query(MasterDataOption)
        .filter(
            MasterDataOption.category == "ISSUE_TYPE",
            MasterDataOption.tenant_id.is_(None),
        )
        .first()
    )
    sev = (
        db_session.query(MasterDataOption)
        .filter(
            MasterDataOption.category == "SEVERITY",
            MasterDataOption.tenant_id.is_(None),
        )
        .first()
    )
    bug_wf = (
        db_session.query(Workflow)
        .filter(Workflow.tenant_id.is_(None), Workflow.entity_type == "BUG", Workflow.is_active.is_(True))
        .first()
    )
    issue_wf = (
        db_session.query(Workflow)
        .filter(Workflow.tenant_id.is_(None), Workflow.entity_type == "ISSUE", Workflow.is_active.is_(True))
        .first()
    )
    bug_st = db_session.execute(
        text("SELECT id FROM workflow_states WHERE workflow_id = :w AND is_initial = TRUE LIMIT 1"),
        {"w": str(bug_wf.id)},
    ).fetchone()[0]
    issue_st = db_session.execute(
        text("SELECT id FROM workflow_states WHERE workflow_id = :w AND is_initial = TRUE LIMIT 1"),
        {"w": str(issue_wf.id)},
    ).fetchone()[0]

    yield {
        "tenant": tenant,
        "admin_user": admin_user,
        "escalate_person": escalate_person,
        "lead_role": lead_role,
        "lead_user": lead_user,
        "project_id": proj_id,
        "slug": slug,
        "priorities": priorities,
        "bug_type": bug_type,
        "sev": sev,
        "bug_wf": bug_wf,
        "issue_wf": issue_wf,
        "bug_st": bug_st,
        "issue_st": issue_st,
    }

    db_session.rollback()
    db_session.query(IssueHistory).filter(IssueHistory.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.execute(text("DELETE FROM issues WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.execute(text("DELETE FROM projects WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.query(User).filter(User.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.query(Role).filter(Role.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.delete(tenant)
    db_session.commit()


def test_bug_priority_sla_config_computation_and_escalation(db_session: Session, sla_ctx, monkeypatch):
    sent_calls = []

    def _fake_send_email(**kwargs):
        sent_calls.append(kwargs)
        return True

    monkeypatch.setattr(sla_service_mod, "send_sla_breach_email", _fake_send_email)

    app.dependency_overrides[get_current_user] = lambda: sla_ctx["admin_user"]
    app.dependency_overrides[get_current_tenant_id] = lambda: sla_ctx["tenant"].id

    try:
        client = TestClient(app)

        # 1. GET default SLA settings
        get_res = client.get("/api/v1/tenants/sla-settings")
        assert get_res.status_code == 200, get_res.text
        body = get_res.json()
        assert body["reopen_grace_period_days"] == 7
        assert len(body["bug_priority_slas"]) >= 2

        p_person = body["bug_priority_slas"][0]
        p_role = body["bug_priority_slas"][1]

        # 2. PUT SLA settings with USER escalation on priority 0 and ROLE escalation on priority 1
        put_payload = {
            "reopen_grace_period_days": 10,
            "bug_priority_slas": [
                {
                    "priority_id": p_person["priority_id"],
                    "resolution_hours": 2,
                    "warning_threshold_pct": 75,
                    "escalation_enabled": True,
                    "escalate_to_type": "USER",
                    "escalate_to_user_id": str(sla_ctx["escalate_person"].id),
                    "escalate_to_role_id": None,
                },
                {
                    "priority_id": p_role["priority_id"],
                    "resolution_hours": 6,
                    "warning_threshold_pct": 80,
                    "escalation_enabled": True,
                    "escalate_to_type": "ROLE",
                    "escalate_to_user_id": None,
                    "escalate_to_role_id": str(sla_ctx["lead_role"].id),
                },
            ],
        }
        put_res = client.put("/api/v1/tenants/sla-settings", json=put_payload)
        assert put_res.status_code == 200, put_res.text
        updated = put_res.json()
        assert updated["reopen_grace_period_days"] == 10
        by_pid = {r["priority_id"]: r for r in updated["bug_priority_slas"]}
        assert by_pid[p_person["priority_id"]]["escalate_to_user_name"] == "Priya Manager"
        assert by_pid[p_role["priority_id"]]["escalate_to_role_name"] == "QA Lead"

        # 3. Create BUG & non-bug ISSUE and verify SLA metadata
        bug_res = client.post(
            "/api/v1/issues",
            json={
                "project_id": str(sla_ctx["project_id"]),
                "issue_category": "BUG",
                "title": "Fresh SLA Bug",
                "issue_type_id": str(sla_ctx["bug_type"].id),
                "priority_id": p_person["priority_id"],
                "severity_id": str(sla_ctx["sev"].id),
                "steps_to_reproduce": "1. Open 2. Crash",
            },
        )
        assert bug_res.status_code == 201, bug_res.text
        bug_data = bug_res.json()
        assert bug_data["sla_status"] == "ON_TRACK"
        assert bug_data["sla_target_hours"] == 2.0
        assert bug_data["sla_due_at"] is not None

        task_res = client.post(
            "/api/v1/issues",
            json={
                "project_id": str(sla_ctx["project_id"]),
                "issue_category": "ISSUE",
                "title": "Normal Task No SLA",
                "issue_type_id": str(sla_ctx["bug_type"].id),
                "priority_id": p_person["priority_id"],
            },
        )
        assert task_res.status_code == 201, task_res.text
        assert task_res.json()["sla_status"] is None

        # 4. Backdate two bugs so both breach SLA (one USER-escalated, one ROLE-escalated)
        bug_role_res = client.post(
            "/api/v1/issues",
            json={
                "project_id": str(sla_ctx["project_id"]),
                "issue_category": "BUG",
                "title": "Breached Role Bug",
                "issue_type_id": str(sla_ctx["bug_type"].id),
                "priority_id": p_role["priority_id"],
                "severity_id": str(sla_ctx["sev"].id),
                "steps_to_reproduce": "1. Open 2. Fail",
            },
        )
        assert bug_role_res.status_code == 201, bug_role_res.text
        bug_role_id = bug_role_res.json()["id"]

        old_time = datetime.now(timezone.utc) - timedelta(hours=12)
        db_session.execute(
            text("UPDATE issues SET created_at = :dt WHERE id IN (:id1, :id2)"),
            {"dt": old_time, "id1": bug_data["id"], "id2": bug_role_id},
        )
        db_session.commit()

        # Verify GET shows BREACHED
        get_bug = client.get(f"/api/v1/issues/{bug_data['id']}")
        assert get_bug.status_code == 200
        assert get_bug.json()["sla_status"] == "BREACHED"

        # 5. Trigger escalation check -> sends 2 emails (Priya Manager + QA Lead), logs history
        esc_res = client.post("/api/v1/tenants/sla-escalations/check")
        assert esc_res.status_code == 200, esc_res.text
        esc_data = esc_res.json()
        assert esc_data["breached_count"] == 2
        assert esc_data["escalated_count"] == 2
        emailed_to = {c["recipient_email"] for c in sent_calls}
        assert sla_ctx["escalate_person"].email in emailed_to
        assert sla_ctx["lead_user"].email in emailed_to

        # Verify detail reflects escalated_at & escalated_to and history entry
        after_bug = client.get(f"/api/v1/issues/{bug_data['id']}").json()
        assert after_bug["sla_escalated_at"] is not None
        assert after_bug["sla_escalated_to"] == "Priya Manager"
        hist_fields = [h["field_name"] for h in after_bug["history"]]
        assert "sla_escalation" in hist_fields

        # 6. Idempotent on repeat check
        sent_calls.clear()
        esc_again = client.post("/api/v1/tenants/sla-escalations/check").json()
        assert esc_again["escalated_count"] == 0
        assert len(sent_calls) == 0
    finally:
        app.dependency_overrides.clear()
