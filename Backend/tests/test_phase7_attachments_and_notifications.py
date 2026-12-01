"""
Phase 7: Attachments & Notification Rules Integration Tests
Covers:
- S3 upload intent & presigned upload/download URL generation
- Attachment file size and MIME type validation
- Exclusive target association (issue vs test_execution_result)
- Cross-tenant and cross-project attachment protection
- Attachment deletion with ownership checks
- NotificationRule CRUD and validation
- Event matching, hierarchical recipient resolution, disabled rule filtering
- Deduplication / idempotency
- API endpoints (HTTP layer)
"""
import uuid
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from sqlalchemy import text

from app.main import app
from core.config import settings
from core.database import SessionLocal
from core.dependencies import get_current_user, get_current_tenant_id
from models.user import User
from models.role import Role
from models.tenant import Tenant
from models.test_management import TestSuite, TestCase
from models.test_execution import TestRun, TestExecutionResult
from models.workflow import Workflow
from models.master_data import MasterDataOption
from models.attachment import Attachment
from models.notification_rule import NotificationRule
from schemas.attachment import (
    AttachmentUploadIntent,
)
from schemas.notification_rule import (
    NotificationRuleCreate,
    NotificationRuleUpdate,
    NotificationDispatchEvent,
)
from services.attachment_service import AttachmentService
from services.notification_rule_service import NotificationRuleService
from services.test_execution_service import TestRunService, TestExecutionResultService


# ==========================================
# Fixtures
# ==========================================

@pytest.fixture(autouse=True)
def _mock_s3_credentials(monkeypatch):
    monkeypatch.setattr(settings, "S3_ACCESS_KEY_ID", "test-access-key")
    monkeypatch.setattr(settings, "S3_SECRET_ACCESS_KEY", "test-secret-key")
    monkeypatch.setattr(settings, "S3_PRESIGNED_EXPIRATION_SEC", 3600)


@pytest.fixture(scope="module")
def db_session():
    db = SessionLocal()
    yield db
    db.close()


@pytest.fixture(scope="module")
def test_tenant(db_session: Session):
    tenant = Tenant(
        id=uuid.uuid4(),
        tenant_name="Phase 7 QA Tenant",
        slug=f"p7-qa-{uuid.uuid4().hex[:8]}",
        is_active=True,
    )
    db_session.add(tenant)
    db_session.commit()
    db_session.refresh(tenant)
    yield tenant

    # Cleanup in reverse FK order
    db_session.rollback()
    db_session.query(Attachment).filter(Attachment.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.query(NotificationRule).filter(NotificationRule.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.query(TestExecutionResult).filter(TestExecutionResult.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.query(TestRun).filter(TestRun.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.execute(text("DELETE FROM test_steps WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.query(TestCase).filter(TestCase.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.query(TestSuite).filter(TestSuite.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.execute(text("DELETE FROM issues WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.execute(text("DELETE FROM projects WHERE tenant_id = :t"), {"t": str(tenant.id)})
    db_session.query(User).filter(User.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.query(Role).filter(Role.tenant_id == tenant.id).delete(synchronize_session=False)
    db_session.delete(tenant)
    db_session.commit()


@pytest.fixture(scope="module")
def test_project(db_session: Session, test_tenant: Tenant):
    slug = f"QA7-{uuid.uuid4().hex[:6].upper()}"
    proj_id = uuid.uuid4()
    db_session.execute(
        text(
            "INSERT INTO projects (id, tenant_id, name, slug, description, settings, is_active, created_at, updated_at) "
            "VALUES (:id, :t, :name, :slug, 'Phase 7 Project', '{}'::jsonb, true, NOW(), NOW())"
        ),
        {"id": str(proj_id), "t": str(test_tenant.id), "name": f"Project {slug}", "slug": slug},
    )
    db_session.commit()
    return {"id": proj_id, "slug": slug}


@pytest.fixture(scope="module")
def roles_and_users(db_session: Session, test_tenant: Tenant):
    admin_role = Role(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        role_name="P7 Admin Role",
        description="Phase 7 Admin",
        permissions={
            "admin": True,
            "attachments:create": True,
            "attachments:read": True,
            "attachments:delete": True,
            "notification_rules:create": True,
            "notification_rules:read": True,
            "notification_rules:update": True,
            "notification_rules:delete": True,
            "test_runs:create": True,
            "test_runs:read": True,
            "test_results:create": True,
            "test_results:read": True,
        },
        is_active=True,
    )
    member_role = Role(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        role_name="P7 Member Role",
        description="Phase 7 Member",
        permissions={
            "attachments:create": True,
            "attachments:read": True,
            "test_runs:read": True,
            "test_results:read": True,
            "test_results:create": True,
        },
        is_active=True,
    )
    db_session.add_all([admin_role, member_role])
    db_session.commit()

    admin_user = User(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        email=f"p7-admin-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy_hash",
        first_name="P7",
        last_name="Admin",
        role_id=admin_role.id,
        is_active=True,
        is_platform_admin=False,
    )
    member_user = User(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        email=f"p7-member-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy_hash",
        first_name="P7",
        last_name="Member",
        role_id=member_role.id,
        is_active=True,
        is_platform_admin=False,
    )
    db_session.add_all([admin_user, member_user])
    db_session.commit()
    db_session.refresh(admin_user)
    db_session.refresh(member_user)

    # Secondary tenant for cross-tenant isolation testing
    foreign_tenant = Tenant(
        id=uuid.uuid4(),
        tenant_name="Foreign P7 Tenant",
        slug=f"foreign-p7-{uuid.uuid4().hex[:6]}",
        is_active=True,
    )
    db_session.add(foreign_tenant)
    db_session.commit()

    foreign_role = Role(
        id=uuid.uuid4(),
        tenant_id=foreign_tenant.id,
        role_name="Foreign Admin",
        permissions={"admin": True},
        is_active=True,
    )
    db_session.add(foreign_role)
    db_session.commit()

    foreign_user = User(
        id=uuid.uuid4(),
        tenant_id=foreign_tenant.id,
        email=f"foreign-p7-{uuid.uuid4().hex[:6]}@example.com",
        password_hash="dummy_hash",
        first_name="Foreign",
        last_name="Admin",
        role_id=foreign_role.id,
        is_active=True,
        is_platform_admin=False,
    )
    db_session.add(foreign_user)
    db_session.commit()

    yield {
        "admin_role": admin_role,
        "member_role": member_role,
        "admin_user": admin_user,
        "member_user": member_user,
        "foreign_tenant": foreign_tenant,
        "foreign_user": foreign_user,
        "foreign_role": foreign_role,
    }

    # Teardown secondary tenant
    db_session.rollback()
    db_session.query(User).filter(User.tenant_id == foreign_tenant.id).delete(synchronize_session=False)
    db_session.query(Role).filter(Role.tenant_id == foreign_tenant.id).delete(synchronize_session=False)
    db_session.delete(foreign_tenant)
    db_session.commit()


@pytest.fixture(scope="module")
def global_master_data(db_session: Session):
    mdos = db_session.query(MasterDataOption).filter(MasterDataOption.tenant_id.is_(None)).all()
    result = {}
    for m in mdos:
        result.setdefault(m.category, []).append(m)
    return result


@pytest.fixture(scope="module")
def sample_issue(db_session: Session, test_tenant: Tenant, test_project: dict, roles_and_users, global_master_data):
    issue_type = global_master_data["ISSUE_TYPE"][0]
    priority = global_master_data["PRIORITY"][0]
    wf_row = db_session.execute(
        text("SELECT id FROM workflows WHERE entity_type='ISSUE' AND is_active=TRUE AND tenant_id IS NULL LIMIT 1")
    ).fetchone()
    st_row = db_session.execute(
        text("SELECT id FROM workflow_states WHERE workflow_id=:w AND is_initial=TRUE LIMIT 1"),
        {"w": str(wf_row[0])}
    ).fetchone()
    issue_id = uuid.uuid4()
    db_session.execute(text("""
        INSERT INTO issues (id, tenant_id, project_id, issue_key, issue_number, title,
            issue_category, issue_type_id, priority_id, workflow_id, current_state_id, reporter_id)
        VALUES (:id, :t, :p, :key, :num, 'Attachment Test Issue',
            'ISSUE', :it, :pr, :wf, :st, :rep)
    """), {
        "id": str(issue_id), "t": str(test_tenant.id), "p": str(test_project["id"]),
        "key": f"{test_project['slug']}-ATT-{uuid.uuid4().int % 999}",
        "num": uuid.uuid4().int % 999999,
        "it": str(issue_type.id), "pr": str(priority.id),
        "wf": str(wf_row[0]), "st": str(st_row[0]),
        "rep": str(roles_and_users["admin_user"].id),
    })
    db_session.commit()
    return issue_id


@pytest.fixture(scope="module")
def sample_execution_result(db_session: Session, test_tenant: Tenant, test_project: dict, roles_and_users, global_master_data):
    # Create test suite and test case
    tc_wf = db_session.query(Workflow).filter(
        Workflow.tenant_id.is_(None), Workflow.entity_type == "TEST_CASE", Workflow.is_active.is_(True)
    ).first()
    suite = TestSuite(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        project_id=test_project["id"],
        name=f"Suite {uuid.uuid4().hex[:6]}",
    )
    db_session.add(suite)
    db_session.flush()

    tc_st = db_session.execute(
        text("SELECT id FROM workflow_states WHERE workflow_id = :w AND is_initial = TRUE LIMIT 1"),
        {"w": str(tc_wf.id)}
    ).fetchone()

    tc = TestCase(
        id=uuid.uuid4(),
        tenant_id=test_tenant.id,
        project_id=test_project["id"],
        test_suite_id=suite.id,
        case_key=f"{test_project['slug']}-TC-ATT",
        case_number=uuid.uuid4().int % 99999,
        title="TC for attachment test",
        priority_id=global_master_data["PRIORITY"][0].id,
        execution_type_id=global_master_data["EXECUTION_TYPE"][0].id,
        workflow_id=tc_wf.id,
        current_state_id=tc_st[0],
        created_by_user_id=roles_and_users["admin_user"].id,
    )
    db_session.add(tc)
    db_session.commit()

    run = TestRunService.create_test_run(
        db=db_session,
        data=__import__('schemas.test_execution', fromlist=['TestRunCreate']).TestRunCreate(
            project_id=test_project["id"], name="Attachment Test Run"
        ),
        current_user=roles_and_users["admin_user"],
        tenant_id=test_tenant.id,
    )
    passed_opt = next(o for o in global_master_data["TEST_STATUS"] if o.code == "PASSED")
    result = TestExecutionResultService.create_result(
        db=db_session,
        test_run_id=run.id,
        data=__import__('schemas.test_execution', fromlist=['TestExecutionResultCreate']).TestExecutionResultCreate(
            test_case_id=tc.id,
            execution_status_id=passed_opt.id,
            notes="Run for attachment test",
        ),
        current_user=roles_and_users["admin_user"],
        tenant_id=test_tenant.id,
    )
    return result.id


def _make_client(user: User, tenant_id: uuid.UUID) -> TestClient:
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[get_current_tenant_id] = lambda: tenant_id
    return TestClient(app, raise_server_exceptions=True)


# ==========================================
# 1. Attachment Tests
# ==========================================

class TestAttachments:

    def test_request_upload_intent_for_issue_success(
        self, db_session, test_tenant, sample_issue, roles_and_users
    ):
        data = AttachmentUploadIntent(
            file_name="error_log.txt",
            file_size_bytes=1024,
            mime_type="text/plain",
            sha256_hash="e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
            issue_id=sample_issue,
        )
        resp = AttachmentService.request_upload_intent(
            db=db_session,
            data=data,
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        assert resp.attachment_id is not None
        assert "error_log.txt" in resp.s3_key
        assert resp.upload_url.startswith("http") or "s3" in resp.upload_url
        assert resp.expires_in_sec == 3600

    def test_request_upload_intent_for_test_execution_result_success(
        self, db_session, test_tenant, sample_execution_result, roles_and_users
    ):
        data = AttachmentUploadIntent(
            file_name="test_screenshot.png",
            file_size_bytes=20480,
            mime_type="image/png",
            sha256_hash="a591a6d40bf420404a011733cfb7b190d62c65bf0bcda32b57b277d9ad9f146e",
            test_execution_result_id=sample_execution_result,
        )
        resp = AttachmentService.request_upload_intent(
            db=db_session,
            data=data,
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        assert resp.attachment_id is not None
        assert "executions" in resp.s3_key
        assert resp.upload_url is not None

    def test_exclusive_target_enforcement(self, sample_issue, sample_execution_result):
        # Both targets specified -> must fail validation
        with pytest.raises(ValueError):
            AttachmentUploadIntent(
                file_name="test.png",
                file_size_bytes=100,
                mime_type="image/png",
                sha256_hash="a" * 64,
                issue_id=sample_issue,
                test_execution_result_id=sample_execution_result,
            )
        # Neither target specified -> must fail validation
        with pytest.raises(ValueError):
            AttachmentUploadIntent(
                file_name="test.png",
                file_size_bytes=100,
                mime_type="image/png",
                sha256_hash="a" * 64,
            )

    def test_file_size_validation(self, db_session, test_tenant, sample_issue, roles_and_users):
        # Zero bytes
        with pytest.raises(ValueError):
            AttachmentUploadIntent(
                file_name="zero.txt",
                file_size_bytes=0,
                mime_type="text/plain",
                sha256_hash="a" * 64,
                issue_id=sample_issue,
            )
        # Exceeds 25 MB (26214400 bytes)
        with pytest.raises(ValueError):
            AttachmentUploadIntent(
                file_name="toolarge.zip",
                file_size_bytes=30000000,
                mime_type="application/zip",
                sha256_hash="a" * 64,
                issue_id=sample_issue,
            )

    def test_disallowed_mime_type_rejected(self, db_session, test_tenant, sample_issue, roles_and_users):
        data = AttachmentUploadIntent(
            file_name="virus.exe",
            file_size_bytes=5000,
            mime_type="application/x-msdownload",  # Disallowed
            sha256_hash="b" * 64,
            issue_id=sample_issue,
        )
        with pytest.raises(HTTPException) as exc:
            AttachmentService.request_upload_intent(
                db=db_session,
                data=data,
                current_user=roles_and_users["admin_user"],
                tenant_id=test_tenant.id,
            )
        assert exc.value.status_code == 400

    def test_cross_tenant_target_rejected(self, db_session, test_tenant, sample_issue, roles_and_users):
        # Using foreign tenant context with an issue belonging to test_tenant
        data = AttachmentUploadIntent(
            file_name="doc.pdf",
            file_size_bytes=4000,
            mime_type="application/pdf",
            sha256_hash="c" * 64,
            issue_id=sample_issue,
        )
        with pytest.raises(HTTPException) as exc:
            AttachmentService.request_upload_intent(
                db=db_session,
                data=data,
                current_user=roles_and_users["foreign_user"],
                tenant_id=roles_and_users["foreign_tenant"].id,  # Mismatched tenant
            )
        assert exc.value.status_code == 404

    def test_get_attachment_and_download_url(self, db_session, test_tenant, sample_issue, roles_and_users):
        intent = AttachmentUploadIntent(
            file_name="report.pdf",
            file_size_bytes=5000,
            mime_type="application/pdf",
            sha256_hash="d" * 64,
            issue_id=sample_issue,
        )
        created = AttachmentService.request_upload_intent(
            db=db_session, data=intent, current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id
        )
        att = AttachmentService.get_attachment(db_session, created.attachment_id, tenant_id=test_tenant.id)
        assert att.id == created.attachment_id
        assert att.download_url is not None
        assert "report.pdf" in att.file_name

    def test_cross_tenant_attachment_download_blocked(self, db_session, test_tenant, sample_issue, roles_and_users):
        intent = AttachmentUploadIntent(
            file_name="secret.pdf",
            file_size_bytes=5000,
            mime_type="application/pdf",
            sha256_hash="e" * 64,
            issue_id=sample_issue,
        )
        created = AttachmentService.request_upload_intent(
            db=db_session, data=intent, current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id
        )
        with pytest.raises(HTTPException) as exc:
            AttachmentService.get_attachment(
                db_session, created.attachment_id, tenant_id=roles_and_users["foreign_tenant"].id
            )
        assert exc.value.status_code == 404

    def test_delete_attachment_by_uploader(self, db_session, test_tenant, sample_issue, roles_and_users):
        db_session.execute(
            text(
                "INSERT INTO issue_assignees (id, tenant_id, issue_id, user_id) "
                "VALUES (:id, :t, :i, :u) ON CONFLICT DO NOTHING"
            ),
            {
                "id": str(uuid.uuid4()),
                "t": str(test_tenant.id),
                "i": str(sample_issue),
                "u": str(roles_and_users["member_user"].id),
            },
        )
        db_session.commit()
        intent = AttachmentUploadIntent(
            file_name="delete_me.txt",
            file_size_bytes=100,
            mime_type="text/plain",
            sha256_hash="f" * 64,
            issue_id=sample_issue,
        )
        created = AttachmentService.request_upload_intent(
            db=db_session, data=intent, current_user=roles_and_users["member_user"], tenant_id=test_tenant.id
        )
        # Uploader can delete their own attachment
        AttachmentService.delete_attachment(
            db=db_session,
            attachment_id=created.attachment_id,
            current_user=roles_and_users["member_user"],
            tenant_id=test_tenant.id,
        )
        # Verify 404 after deletion
        with pytest.raises(HTTPException) as exc:
            AttachmentService.get_attachment(db_session, created.attachment_id, tenant_id=test_tenant.id)
        assert exc.value.status_code == 404


# ==========================================
# 2. Notification Rules Tests
# ==========================================

class TestNotificationRules:

    def test_create_notification_rule_success(self, db_session, test_tenant, test_project, roles_and_users):
        data = NotificationRuleCreate(
            event_type="ISSUE_CREATED",
            project_id=test_project["id"],
            target_role_id=roles_and_users["admin_role"].id,
            target_channel="EMAIL",
            is_active=True,
            template_config={"subject_prefix": "[BugTracker]"},
        )
        rule = NotificationRuleService.create_rule(
            db=db_session,
            data=data,
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        assert rule.id is not None
        assert rule.tenant_id == test_tenant.id
        assert rule.event_type == "ISSUE_CREATED"
        assert rule.target_channel == "EMAIL"
        assert rule.is_active is True

    def test_invalid_event_type_rejected(self, db_session, test_tenant, roles_and_users):
        data = NotificationRuleCreate(
            event_type="INVALID_NON_EXISTENT_EVENT",
            target_channel="EMAIL",
        )
        with pytest.raises(HTTPException) as exc:
            NotificationRuleService.create_rule(
                db=db_session, data=data, current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id
            )
        assert exc.value.status_code == 400

    def test_invalid_channel_rejected(self, db_session, test_tenant, roles_and_users):
        data = NotificationRuleCreate(
            event_type="ISSUE_CREATED",
            target_channel="CARRIER_PIGEON",
        )
        with pytest.raises(HTTPException) as exc:
            NotificationRuleService.create_rule(
                db=db_session, data=data, current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id
            )
        assert exc.value.status_code == 400

    def test_cross_tenant_role_rejected(self, db_session, test_tenant, roles_and_users):
        data = NotificationRuleCreate(
            event_type="ISSUE_CREATED",
            target_role_id=roles_and_users["foreign_role"].id,  # Foreign tenant role
            target_channel="EMAIL",
        )
        with pytest.raises(HTTPException) as exc:
            NotificationRuleService.create_rule(
                db=db_session, data=data, current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id
            )
        assert exc.value.status_code == 400

    def test_list_and_update_notification_rule(self, db_session, test_tenant, test_project, roles_and_users):
        rule = NotificationRuleService.create_rule(
            db=db_session,
            data=NotificationRuleCreate(
                event_type="ISSUE_STATUS_CHANGED",
                project_id=test_project["id"],
                target_channel="EMAIL",
            ),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        # Update
        updated = NotificationRuleService.update_rule(
            db=db_session,
            rule_id=rule.id,
            data=NotificationRuleUpdate(is_active=False),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        assert updated.is_active is False

        # List
        rules, total = NotificationRuleService.list_rules(
            db=db_session, tenant_id=test_tenant.id, event_type="ISSUE_STATUS_CHANGED"
        )
        assert total >= 1

    def test_event_matching_and_dispatch(self, db_session, test_tenant, test_project, roles_and_users):
        # Create an active rule for ISSUE_ASSIGNED
        NotificationRuleService.create_rule(
            db=db_session,
            data=NotificationRuleCreate(
                event_type="ISSUE_ASSIGNED",
                project_id=test_project["id"],
                target_role_id=roles_and_users["admin_role"].id,
                target_channel="EMAIL",
                is_active=True,
            ),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        event = NotificationDispatchEvent(
            event_type="ISSUE_ASSIGNED",
            tenant_id=test_tenant.id,
            project_id=test_project["id"],
            subject="Issue QA-1 Assigned to You",
            body="You have been assigned to issue QA-1.",
        )
        dispatched = NotificationRuleService.dispatch_event(db_session, event)
        assert dispatched >= 1

    def test_disabled_rule_not_dispatched(self, db_session, test_tenant, test_project, roles_and_users):
        # Create an INACTIVE rule
        NotificationRuleService.create_rule(
            db=db_session,
            data=NotificationRuleCreate(
                event_type="TEST_EXECUTION_FAILED",
                project_id=test_project["id"],
                target_channel="EMAIL",
                is_active=False,  # Inactive
            ),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        event = NotificationDispatchEvent(
            event_type="TEST_EXECUTION_FAILED",
            tenant_id=test_tenant.id,
            project_id=test_project["id"],
            subject="Test Execution Failed",
            body="Run failed",
        )
        dispatched = NotificationRuleService.dispatch_event(db_session, event)
        assert dispatched == 0

    def test_event_deduplication(self, db_session, test_tenant, test_project, roles_and_users):
        # First dispatch succeeds
        event = NotificationDispatchEvent(
            event_type="COMMENT_ADDED",
            tenant_id=test_tenant.id,
            project_id=test_project["id"],
            subject=f"New comment on issue {uuid.uuid4().hex[:6]}",
            body="Comment body text",
        )
        # Create matching rule
        NotificationRuleService.create_rule(
            db=db_session,
            data=NotificationRuleCreate(
                event_type="COMMENT_ADDED",
                project_id=test_project["id"],
                target_channel="EMAIL",
                is_active=True,
            ),
            current_user=roles_and_users["admin_user"],
            tenant_id=test_tenant.id,
        )
        d1 = NotificationRuleService.dispatch_event(db_session, event)
        assert d1 >= 1

        # Identical immediate re-dispatch should be deduplicated (return 0)
        d2 = NotificationRuleService.dispatch_event(db_session, event)
        assert d2 == 0


# ==========================================
# 3. HTTP Endpoints Tests
# ==========================================

class TestPhase7API:

    def test_post_upload_intent_endpoint(self, db_session, test_tenant, sample_issue, roles_and_users):
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        res = client.post(
            "/api/v1/attachments/upload-intent",
            json={
                "file_name": "api_file.png",
                "file_size_bytes": 1024,
                "mime_type": "image/png",
                "sha256_hash": "a" * 64,
                "issue_id": str(sample_issue),
            },
        )
        assert res.status_code == 201, res.text
        data = res.json()
        assert "attachment_id" in data
        assert "upload_url" in data

    def test_get_attachment_endpoint(self, db_session, test_tenant, sample_issue, roles_and_users):
        intent = AttachmentUploadIntent(
            file_name="api_get.txt",
            file_size_bytes=500,
            mime_type="text/plain",
            sha256_hash="b" * 64,
            issue_id=sample_issue,
        )
        created = AttachmentService.request_upload_intent(
            db=db_session, data=intent, current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id
        )
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        res = client.get(f"/api/v1/attachments/{created.attachment_id}")
        assert res.status_code == 200
        assert res.json()["download_url"] is not None

    def test_delete_attachment_endpoint(self, db_session, test_tenant, sample_issue, roles_and_users):
        intent = AttachmentUploadIntent(
            file_name="api_del.txt",
            file_size_bytes=500,
            mime_type="text/plain",
            sha256_hash="c" * 64,
            issue_id=sample_issue,
        )
        created = AttachmentService.request_upload_intent(
            db=db_session, data=intent, current_user=roles_and_users["admin_user"], tenant_id=test_tenant.id
        )
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)
        res = client.delete(f"/api/v1/attachments/{created.attachment_id}")
        assert res.status_code == 204

    def test_notification_rule_crud_endpoints(self, db_session, test_tenant, test_project, roles_and_users):
        client = _make_client(roles_and_users["admin_user"], test_tenant.id)

        # POST
        post_res = client.post(
            "/api/v1/notification-rules",
            json={
                "event_type": "APPROVAL_REQUESTED",
                "project_id": str(test_project["id"]),
                "target_channel": "EMAIL",
                "is_active": True,
            },
        )
        assert post_res.status_code == 201, post_res.text
        rule_id = post_res.json()["id"]

        # GET
        get_res = client.get(f"/api/v1/notification-rules/{rule_id}")
        assert get_res.status_code == 200
        assert get_res.json()["event_type"] == "APPROVAL_REQUESTED"

        # PUT
        put_res = client.put(
            f"/api/v1/notification-rules/{rule_id}",
            json={"is_active": False},
        )
        assert put_res.status_code == 200
        assert put_res.json()["is_active"] is False

        # DELETE
        del_res = client.delete(f"/api/v1/notification-rules/{rule_id}")
        assert del_res.status_code == 204

    def test_unauthenticated_request_rejected(self):
        app.dependency_overrides.clear()
        client = TestClient(app, raise_server_exceptions=False)
        assert client.get("/api/v1/attachments").status_code in (401, 403, 422)
        assert client.get("/api/v1/notification-rules").status_code in (401, 403, 422)
