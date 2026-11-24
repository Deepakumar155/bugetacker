import uuid
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.main import app
from core.database import SessionLocal
from models.user import User
from models.role import Role
from models.tenant import Tenant
from models.master_data import MasterDataOption, FieldDefinition
from schemas.master_data import (
    MasterDataCategory,
    EntityType,
    FieldType,
    MasterDataOptionCreate,
    MasterDataOptionUpdate,
    FieldDefinitionCreate,
    FieldDefinitionUpdate,
)
from services.master_data_service import (
    MasterDataService,
    FieldDefinitionService,
)
from core.dependencies import get_current_user, get_current_tenant_id


# ==========================================
# Fixtures
# ==========================================

@pytest.fixture(scope="module")
def db_session():
    db = SessionLocal()
    yield db
    db.close()


@pytest.fixture(scope="module")
def test_tenant(db_session: Session):
    tenant = Tenant(
        id=uuid.uuid4(),
        tenant_name="Phase 2 Test Tenant",
        slug=f"p2-test-{uuid.uuid4().hex[:8]}",
        is_active=True,
    )
    db_session.add(tenant)
    db_session.commit()
    db_session.refresh(tenant)
    yield tenant

    # Cleanup
    db_session.query(MasterDataOption).filter(MasterDataOption.tenant_id == tenant.id).delete()
    db_session.query(FieldDefinition).filter(FieldDefinition.tenant_id == tenant.id).delete()
    db_session.delete(tenant)
    db_session.commit()


@pytest.fixture(scope="module")
def foreign_tenant(db_session: Session):
    tenant = Tenant(
        id=uuid.uuid4(),
        tenant_name="Foreign Tenant",
        slug=f"foreign-{uuid.uuid4().hex[:8]}",
        is_active=True,
    )
    db_session.add(tenant)
    db_session.commit()
    db_session.refresh(tenant)
    yield tenant

    db_session.query(MasterDataOption).filter(MasterDataOption.tenant_id == tenant.id).delete()
    db_session.query(FieldDefinition).filter(FieldDefinition.tenant_id == tenant.id).delete()
    db_session.delete(tenant)
    db_session.commit()


@pytest.fixture(scope="module")
def tenant_admin_user(test_tenant: Tenant):
    user = User()
    user.id = uuid.uuid4()
    user.is_platform_admin = False
    user.tenant_id = test_tenant.id
    user.is_active = True
    role = Role()
    role.id = uuid.uuid4()
    role.role_name = "tenant_admin"
    role.permissions = {"admin": True, "master_data:manage": True}
    role.is_active = True
    user.role = role
    return user


@pytest.fixture(scope="module")
def regular_member_user(test_tenant: Tenant):
    user = User()
    user.id = uuid.uuid4()
    user.is_platform_admin = False
    user.tenant_id = test_tenant.id
    user.is_active = True
    role = Role()
    role.id = uuid.uuid4()
    role.role_name = "developer"
    role.permissions = {"issues:read": True}
    role.is_active = True
    user.role = role
    return user


@pytest.fixture(scope="module")
def platform_admin_user():
    admin = User()
    admin.id = uuid.uuid4()
    admin.is_platform_admin = True
    admin.tenant_id = None
    admin.is_active = True
    role = Role()
    role.id = uuid.uuid4()
    role.role_name = "superadmin"
    role.permissions = {"*": True}
    role.is_active = True
    admin.role = role
    admin.tenant = None
    return admin


# ==========================================
# 1. 3-Tier Configuration Fallback Tests
# ==========================================

def test_resolve_global_defaults(db_session: Session, test_tenant: Tenant):
    """Global defaults (Tier 1) should be returned when no tenant overrides exist."""
    resolved = MasterDataService.resolve_options(
        db=db_session,
        category="PRIORITY",
        tenant_id=test_tenant.id,
    )
    codes = [r.code for r in resolved]
    assert "LOW" in codes
    assert "MEDIUM" in codes
    assert "HIGH" in codes
    assert "CRITICAL" in codes


def test_resolve_tenant_override(db_session: Session, test_tenant: Tenant, tenant_admin_user: User):
    """A tenant override (Tier 2) should shadow the global default with the same code."""
    # Create tenant override for 'CRITICAL' with a custom color
    custom_color = "#FF00AA"
    override_data = MasterDataOptionCreate(
        category=MasterDataCategory.PRIORITY,
        code="CRITICAL",
        display_name="Critical Emergency",
        color_hex=custom_color,
        sort_order=40,
    )
    MasterDataService.create_option(
        db=db_session,
        data=override_data,
        current_user=tenant_admin_user,
        tenant_id=test_tenant.id,
    )

    resolved = MasterDataService.resolve_options(
        db=db_session,
        category="PRIORITY",
        tenant_id=test_tenant.id,
    )
    critical_opt = next(r for r in resolved if r.code == "CRITICAL")
    assert critical_opt.display_name == "Critical Emergency"
    assert critical_opt.color_hex == custom_color
    assert critical_opt.tenant_id == test_tenant.id


def test_resolve_project_override(db_session: Session, test_tenant: Tenant, tenant_admin_user: User):
    """A project override (Tier 3) takes highest precedence over tenant and global tiers."""
    project_id = uuid.uuid4()
    proj_color = "#112233"

    proj_override = MasterDataOptionCreate(
        category=MasterDataCategory.PRIORITY,
        code="CRITICAL",
        display_name="Project Special Critical",
        color_hex=proj_color,
        sort_order=45,
        project_id=project_id,
    )
    MasterDataService.create_option(
        db=db_session,
        data=proj_override,
        current_user=tenant_admin_user,
        tenant_id=test_tenant.id,
    )

    # Resolve without project_id -> returns tenant override
    resolved_tenant = MasterDataService.resolve_options(
        db=db_session,
        category="PRIORITY",
        tenant_id=test_tenant.id,
        project_id=None,
    )
    crit_tenant = next(r for r in resolved_tenant if r.code == "CRITICAL")
    assert crit_tenant.display_name == "Critical Emergency"

    # Resolve WITH project_id -> returns project override (Tier 3)
    resolved_proj = MasterDataService.resolve_options(
        db=db_session,
        category="PRIORITY",
        tenant_id=test_tenant.id,
        project_id=project_id,
    )
    crit_proj = next(r for r in resolved_proj if r.code == "CRITICAL")
    assert crit_proj.display_name == "Project Special Critical"
    assert crit_proj.color_hex == proj_color
    assert crit_proj.project_id == project_id


def test_tenant_deactivation_shadows_global_option(db_session: Session, test_tenant: Tenant, tenant_admin_user: User):
    """Deactivating an option in Tier 2 shadows and excludes the global default from active resolution."""
    # Create deactivated option for 'LOW'
    deactivated_low = MasterDataOptionCreate(
        category=MasterDataCategory.PRIORITY,
        code="LOW",
        display_name="Deactivated Low",
        sort_order=10,
    )
    opt = MasterDataService.create_option(
        db=db_session,
        data=deactivated_low,
        current_user=tenant_admin_user,
        tenant_id=test_tenant.id,
    )
    MasterDataService.update_option(
        db=db_session,
        option_id=opt.id,
        data=MasterDataOptionUpdate(is_active=False),
        current_user=tenant_admin_user,
    )

    resolved = MasterDataService.resolve_options(
        db=db_session,
        category="PRIORITY",
        tenant_id=test_tenant.id,
        include_inactive=False,
    )
    codes = [r.code for r in resolved]
    assert "LOW" not in codes

    # Include inactive should reveal it
    resolved_all = MasterDataService.resolve_options(
        db=db_session,
        category="PRIORITY",
        tenant_id=test_tenant.id,
        include_inactive=True,
    )
    codes_all = [r.code for r in resolved_all]
    assert "LOW" in codes_all


# ==========================================
# 2. RBAC & Security Boundaries Tests
# ==========================================

def test_tenant_user_cannot_create_global_option(db_session: Session, tenant_admin_user: User):
    """Ordinary tenant users cannot create global master data options."""
    data = MasterDataOptionCreate(
        category=MasterDataCategory.ISSUE_TYPE,
        code="GLOBAL_TEST",
        display_name="Global Test",
    )
    from fastapi import HTTPException
    with pytest.raises(HTTPException) as exc_info:
        MasterDataService.create_option(
            db=db_session,
            data=data,
            current_user=tenant_admin_user,
            tenant_id=None,  # Attempting global creation
        )
    assert exc_info.value.status_code == 403


def test_tenant_user_cannot_edit_global_option(db_session: Session, tenant_admin_user: User):
    """Tenant users cannot edit global system options directly."""
    global_opt = db_session.query(MasterDataOption).filter(
        MasterDataOption.tenant_id.is_(None),
        MasterDataOption.category == "PRIORITY",
        MasterDataOption.code == "HIGH"
    ).first()
    assert global_opt is not None

    from fastapi import HTTPException
    with pytest.raises(HTTPException) as exc_info:
        MasterDataService.update_option(
            db=db_session,
            option_id=global_opt.id,
            data=MasterDataOptionUpdate(display_name="Hacked High"),
            current_user=tenant_admin_user,
        )
    assert exc_info.value.status_code == 403
    assert "Cannot modify a global master data option" in exc_info.value.detail


def test_cross_tenant_option_isolation(db_session: Session, test_tenant: Tenant, foreign_tenant: Tenant, tenant_admin_user: User):
    """A tenant user cannot update or view another tenant's private option."""
    # Create option belonging to foreign_tenant
    foreign_opt = MasterDataOption(
        tenant_id=foreign_tenant.id,
        category="ISSUE_TYPE",
        code="FOREIGN_TASK",
        display_name="Foreign Task",
        is_active=True,
    )
    db_session.add(foreign_opt)
    db_session.commit()
    db_session.refresh(foreign_opt)

    from fastapi import HTTPException
    with pytest.raises(HTTPException) as exc_info:
        MasterDataService.update_option(
            db=db_session,
            option_id=foreign_opt.id,
            data=MasterDataOptionUpdate(display_name="Attempted Hijack"),
            current_user=tenant_admin_user,
        )
    assert exc_info.value.status_code == 403
    assert "Cross-tenant modification forbidden" in exc_info.value.detail


def test_duplicate_code_in_same_scope_rejected(db_session: Session, test_tenant: Tenant, tenant_admin_user: User):
    """Creating an option with a duplicate code in the same scope raises 409 Conflict."""
    data = MasterDataOptionCreate(
        category=MasterDataCategory.SEVERITY,
        code="BLOCKER_NEW",
        display_name="Blocker New",
    )
    MasterDataService.create_option(
        db=db_session,
        data=data,
        current_user=tenant_admin_user,
        tenant_id=test_tenant.id,
    )

    from fastapi import HTTPException
    with pytest.raises(HTTPException) as exc_info:
        MasterDataService.create_option(
            db=db_session,
            data=data,
            current_user=tenant_admin_user,
            tenant_id=test_tenant.id,
        )
    assert exc_info.value.status_code == 409


# ==========================================
# 3. Dynamic Custom Field Definitions & Validation Tests
# ==========================================

def test_create_and_resolve_custom_fields(db_session: Session, test_tenant: Tenant, tenant_admin_user: User):
    """Create custom fields and verify 3-tier resolution."""
    field_data = FieldDefinitionCreate(
        entity_type=EntityType.ISSUE,
        field_key="browser_version",
        field_label="Browser Version",
        field_type=FieldType.STRING,
        is_required=True,
        validation_rules={"min_length": 3, "max_length": 20},
    )
    created = FieldDefinitionService.create_field(
        db=db_session,
        data=field_data,
        current_user=tenant_admin_user,
        tenant_id=test_tenant.id,
    )
    assert created.field_key == "browser_version"
    assert created.is_required is True

    resolved = FieldDefinitionService.resolve_fields(
        db=db_session,
        entity_type="ISSUE",
        tenant_id=test_tenant.id,
    )
    keys = [f.field_key for f in resolved]
    assert "browser_version" in keys


def test_validate_custom_field_values_success(db_session: Session, test_tenant: Tenant, tenant_admin_user: User):
    """Valid custom field values pass validation."""
    # Add a single-select field
    select_data = FieldDefinitionCreate(
        entity_type=EntityType.ISSUE,
        field_key="customer_impact",
        field_label="Customer Impact",
        field_type=FieldType.SINGLE_SELECT,
        is_required=False,
        validation_rules={"allowed_options": ["High", "Medium", "Low"]},
    )
    FieldDefinitionService.create_field(
        db=db_session,
        data=select_data,
        current_user=tenant_admin_user,
        tenant_id=test_tenant.id,
    )

    payload = {
        "browser_version": "Chrome 122",
        "customer_impact": "High",
    }
    result = FieldDefinitionService.validate_custom_field_values(
        db=db_session,
        entity_type="ISSUE",
        values=payload,
        tenant_id=test_tenant.id,
    )
    assert result.is_valid is True
    assert len(result.errors) == 0


def test_validate_custom_field_values_failures(db_session: Session, test_tenant: Tenant):
    """Invalid custom field values report field-specific errors."""
    # Missing required field 'browser_version', and invalid option for 'customer_impact'
    payload = {
        "customer_impact": "Disastrous",  # Not in allowed_options
    }
    result = FieldDefinitionService.validate_custom_field_values(
        db=db_session,
        entity_type="ISSUE",
        values=payload,
        tenant_id=test_tenant.id,
    )
    assert result.is_valid is False
    assert "browser_version" in result.errors
    assert "customer_impact" in result.errors


# ==========================================
# 4. API Endpoints Integration Tests (TestClient)
# ==========================================

def test_api_resolve_master_data_options(test_tenant: Tenant, tenant_admin_user: User):
    """Test GET /api/v1/master-data/options endpoint."""
    app.dependency_overrides[get_current_tenant_id] = lambda: test_tenant.id
    app.dependency_overrides[get_current_user] = lambda: tenant_admin_user

    client = TestClient(app)
    response = client.get("/api/v1/master-data/options?category=ISSUE_TYPE")
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
    assert len(data) >= 4

    app.dependency_overrides.clear()


def test_api_create_master_data_option(test_tenant: Tenant, tenant_admin_user: User):
    """Test POST /api/v1/master-data/options endpoint."""
    app.dependency_overrides[get_current_tenant_id] = lambda: test_tenant.id
    app.dependency_overrides[get_current_user] = lambda: tenant_admin_user

    client = TestClient(app)
    payload = {
        "category": "ISSUE_TYPE",
        "code": f"FEAT_{uuid.uuid4().hex[:4].upper()}",
        "display_name": "New Feature",
        "sort_order": 50,
    }
    response = client.post("/api/v1/master-data/options", json=payload)
    assert response.status_code == 201
    data = response.json()
    assert data["code"] == payload["code"]
    assert data["tenant_id"] == str(test_tenant.id)

    app.dependency_overrides.clear()


def test_api_validate_custom_fields_endpoint(test_tenant: Tenant, tenant_admin_user: User):
    """Test POST /api/v1/master-data/fields/validate endpoint."""
    app.dependency_overrides[get_current_tenant_id] = lambda: test_tenant.id
    app.dependency_overrides[get_current_user] = lambda: tenant_admin_user

    client = TestClient(app)
    payload = {
        "entity_type": "ISSUE",
        "values": {
            "browser_version": "Firefox 120",
        }
    }
    response = client.post("/api/v1/master-data/fields/validate", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["is_valid"] is True

    app.dependency_overrides.clear()


def test_api_customize_delete_and_restore_master_data_and_fields(
    db_session: Session,
    test_tenant: Tenant,
    foreign_tenant: Tenant,
    tenant_admin_user: User,
):
    """Tenant can customize global options, hide defaults, delete custom options/fields, and restore defaults without affecting other tenants."""
    global_high = db_session.query(MasterDataOption).filter(
        MasterDataOption.tenant_id.is_(None),
        MasterDataOption.category == "PRIORITY",
        MasterDataOption.code == "HIGH",
    ).first()
    global_medium = db_session.query(MasterDataOption).filter(
        MasterDataOption.tenant_id.is_(None),
        MasterDataOption.category == "PRIORITY",
        MasterDataOption.code == "MEDIUM",
    ).first()
    assert global_high is not None and global_medium is not None

    app.dependency_overrides[get_current_tenant_id] = lambda: test_tenant.id
    app.dependency_overrides[get_current_user] = lambda: tenant_admin_user
    client = TestClient(app)

    try:
        # 1. Effective merged listing across all categories
        eff_resp = client.get("/api/v1/master-data/options/effective")
        assert eff_resp.status_code == 200
        eff_items = eff_resp.json()
        assert len(eff_items) >= 15

        # 2. Customize global 'HIGH' only for test_tenant
        cust_resp = client.put(
            f"/api/v1/master-data/options/{global_high.id}/customize",
            json={"display_name": "P1 - Urgent", "color_hex": "#EE1122", "sort_order": 5},
        )
        assert cust_resp.status_code == 200
        cust_data = cust_resp.json()
        assert cust_data["tenant_id"] == str(test_tenant.id)
        assert cust_data["display_name"] == "P1 - Urgent"
        assert cust_data["color_hex"] == "#EE1122"

        # Foreign tenant still sees untouched global 'High'
        foreign_resolved = MasterDataService.resolve_options(
            db=db_session, category="PRIORITY", tenant_id=foreign_tenant.id
        )
        foreign_high = next(r for r in foreign_resolved if r.code == "HIGH")
        assert foreign_high.display_name == "High"

        # 3. Delete global 'MEDIUM' -> hidden for test_tenant, intact for foreign_tenant
        del_med_resp = client.delete(f"/api/v1/master-data/options/{global_medium.id}")
        assert del_med_resp.status_code == 200
        assert del_med_resp.json()["action"] == "hidden"

        prio_eff = client.get("/api/v1/master-data/options/effective?category=PRIORITY")
        assert prio_eff.status_code == 200
        assert all(opt["code"] != "MEDIUM" for opt in prio_eff.json())

        foreign_codes = [
            r.code for r in MasterDataService.resolve_options(db=db_session, category="PRIORITY", tenant_id=foreign_tenant.id)
        ]
        assert "MEDIUM" in foreign_codes

        # Restore defaults restores hidden defaults
        rest_resp = client.post("/api/v1/master-data/options/restore-defaults?category=PRIORITY")
        assert rest_resp.status_code == 200
        assert rest_resp.json()["restored_count"] >= 1

        prio_after_restore = client.get("/api/v1/master-data/options/effective?category=PRIORITY").json()
        assert any(opt["code"] == "MEDIUM" for opt in prio_after_restore)

        # 4. Create & hard-delete custom tenant option
        custom_resp = client.post(
            "/api/v1/master-data/options",
            json={"category": "PRIORITY", "code": "P9_TEMP", "display_name": "P9 Temp", "sort_order": 99},
        )
        assert custom_resp.status_code == 201
        custom_id = custom_resp.json()["id"]

        del_custom_resp = client.delete(f"/api/v1/master-data/options/{custom_id}")
        assert del_custom_resp.status_code == 200
        assert del_custom_resp.json()["action"] == "deleted"

        # 5. Create & hard-delete custom field definition
        fld_resp = client.post(
            "/api/v1/master-data/fields",
            json={
                "entity_type": "BUG",
                "field_key": "env_temp_del",
                "field_label": "Env Temp",
                "field_type": "STRING",
                "is_required": False,
                "sort_order": 1,
            },
        )
        assert fld_resp.status_code == 201
        fld_id = fld_resp.json()["id"]

        del_fld_resp = client.delete(f"/api/v1/master-data/fields/{fld_id}")
        assert del_fld_resp.status_code == 200
        assert del_fld_resp.json()["action"] == "deleted"
    finally:
        app.dependency_overrides.clear()
