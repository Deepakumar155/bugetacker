"""
Integration test for local attachment upload, list, download/preview, and delete.
"""
import uuid
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.main import app
from core.config import settings
from core.database import SessionLocal
from core.dependencies import get_current_user, get_current_tenant_id
from models.attachment import Attachment
from models.master_data import MasterDataOption
from models.role import Role
from models.tenant import Tenant
from models.user import User
from models.workflow import Workflow


@pytest.fixture(scope="module")
def db_session():
    db = SessionLocal()
    yield db
    db.close()


@pytest.fixture(scope="module")
def local_att_context(db_session: Session):
    tenant = Tenant(
        id=uuid.uuid4(),
        tenant_name="Local Attachment Tenant",
        slug=f"local-att-{uuid.uuid4().hex[:8]}",
        is_active=True,
    )
    db_session.add(tenant)
    db_session.commit()

    role = Role(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        role_name="Local Att Admin",
        permissions={"admin": True},
        is_active=True,
    )
    db_session.add(role)
    db_session.commit()

    user = User(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        email=f"local-att-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy_hash",
        first_name="Local",
        last_name="Tester",
        role_id=role.id,
        is_active=True,
        is_platform_admin=False,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    proj_id = uuid.uuid4()
    slug = f"LATT-{uuid.uuid4().hex[:5].upper()}"
    db_session.execute(
        text(
            "INSERT INTO projects (id, tenant_id, name, slug, description, settings, is_active, created_at, updated_at) "
            "VALUES (:id, :t, :name, :slug, 'Local Att Project', '{}'::jsonb, true, NOW(), NOW())"
        ),
        {"id": str(proj_id), "t": str(tenant.id), "name": f"Project {slug}", "slug": slug},
    )

    it_row = db_session.query(MasterDataOption).filter(
        MasterDataOption.tenant_id.is_(None),
        MasterDataOption.category == "ISSUE_TYPE",
    ).first()
    pr_row = db_session.query(MasterDataOption).filter(
        MasterDataOption.tenant_id.is_(None),
        MasterDataOption.category == "PRIORITY",
    ).first()
    sev_row = db_session.query(MasterDataOption).filter(
        MasterDataOption.tenant_id.is_(None),
        MasterDataOption.category == "SEVERITY",
    ).first()
    wf_row = db_session.query(Workflow).filter(
        Workflow.tenant_id.is_(None),
        Workflow.entity_type == "BUG",
        Workflow.is_active.is_(True),
    ).first()
    st_row = db_session.execute(
        text("SELECT id FROM workflow_states WHERE workflow_id = :w AND is_initial = TRUE LIMIT 1"),
        {"w": str(wf_row.id)},
    ).fetchone()

    issue_id = uuid.uuid4()
    db_session.execute(
        text(
            "INSERT INTO issues (id, tenant_id, project_id, issue_key, issue_number, title, "
            "issue_category, issue_type_id, priority_id, severity_id, steps_to_reproduce, workflow_id, current_state_id, reporter_id) "
            "VALUES (:id, :t, :p, :key, :num, 'Local Attachment Bug', "
            "'BUG', :it, :pr, :sev, '1. Reproduce bug', :wf, :st, :rep)"
        ),
        {
            "id": str(issue_id),
            "t": str(tenant.id),
            "p": str(proj_id),
            "key": f"{slug}-1",
            "num": 1,
            "it": str(it_row.id),
            "pr": str(pr_row.id),
            "sev": str(sev_row.id),
            "wf": str(wf_row.id),
            "st": str(st_row[0]),
            "rep": str(user.id),
        },
    )
    db_session.commit()

    yield {"tenant": tenant, "user": user, "issue_id": issue_id}

    db_session.rollback()
    db_session.query(Attachment).filter(Attachment.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.execute(text("DELETE FROM issues WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.execute(text("DELETE FROM projects WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.query(User).filter(User.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.query(Role).filter(Role.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.delete(tenant)
    db_session.commit()


def test_local_attachment_upload_list_download_delete(local_att_context, tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "ATTACHMENT_STORAGE_BACKEND", "local")
    monkeypatch.setattr(settings, "LOCAL_UPLOAD_DIR", str(tmp_path))

    user = local_att_context["user"]
    tenant = local_att_context["tenant"]
    issue_id = local_att_context["issue_id"]

    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[get_current_tenant_id] = lambda: tenant.id

    try:
        client = TestClient(app)

        # 1. Upload file
        payload = b"hello local attachment content"
        resp = client.post(
            "/api/v1/attachments/upload",
            data={"issue_id": str(issue_id)},
            files={"file": ("screenshot.txt", payload, "text/plain")},
        )
        assert resp.status_code == 201, resp.text
        created = resp.json()
        att_id = created["id"]
        assert created["s3_bucket"] == "local"
        assert created["file_name"] == "screenshot.txt"
        assert created["download_url"] == f"/api/v1/attachments/{att_id}/file"

        # 2. List attachments
        list_resp = client.get("/api/v1/attachments", params={"issue_id": str(issue_id)})
        assert list_resp.status_code == 200, list_resp.text
        items = list_resp.json()["items"]
        assert len(items) == 1
        assert items[0]["id"] == att_id

        # 3. Download file
        dl_resp = client.get(f"/api/v1/attachments/{att_id}/file")
        assert dl_resp.status_code == 200
        assert dl_resp.content == payload
        assert "attachment;" in dl_resp.headers.get("content-disposition", "")

        # 4. Inline preview
        inline_resp = client.get(f"/api/v1/attachments/{att_id}/file", params={"inline": "true"})
        assert inline_resp.status_code == 200
        assert inline_resp.content == payload
        assert "inline;" in inline_resp.headers.get("content-disposition", "")

        # 5. Delete attachment
        del_resp = client.delete(f"/api/v1/attachments/{att_id}")
        assert del_resp.status_code == 204

        # 6. Verify deleted
        list_after = client.get("/api/v1/attachments", params={"issue_id": str(issue_id)})
        assert list_after.status_code == 200
        assert list_after.json()["total"] == 0
    finally:
        app.dependency_overrides.clear()
