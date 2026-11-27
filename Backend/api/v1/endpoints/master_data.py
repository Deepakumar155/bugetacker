from typing import Optional, List
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import (
    get_current_user,
    get_current_tenant_id,
    require_active_role,
    require_permission,
    require_any_permission,
)
from models.user import User
from schemas.master_data import (
    MasterDataCategory,
    EntityType,
    MasterDataOptionCreate,
    MasterDataOptionUpdate,
    MasterDataOptionResponse,
    FieldDefinitionCreate,
    FieldDefinitionUpdate,
    FieldDefinitionResponse,
    CustomFieldValuesValidationRequest,
    CustomFieldValidationResult,
    MasterDataDeleteResponse,
    MasterDataRestoreResponse,
    FieldDefinitionDeleteResponse,
)
from scripts.seed_baseline_data import ensure_default_master_data
from services.master_data_service import (
    MasterDataService,
    FieldDefinitionService,
)

router = APIRouter()


def _resolve_with_baseline_fallback(db: Session, fetch_fn):
    items = fetch_fn()
    if not items and ensure_default_master_data(db):
        items = fetch_fn()
    return items


# ==========================================
# Master Data Options Endpoints
# ==========================================

@router.get(
    "/options",
    response_model=List[MasterDataOptionResponse],
    summary="Resolve master data options with 3-tier fallback"
)
def resolve_master_data_options(
    category: MasterDataCategory = Query(..., description="Master data category to resolve"),
    project_id: Optional[UUID] = Query(None, description="Project ID for project-level overrides"),
    include_inactive: bool = Query(False, description="Include deactivated/shadowed options"),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_active_role),
    db: Session = Depends(get_db),
):
    """
    Returns resolved master data options applying the 3-tier hierarchy:
    Project Override > Tenant Config > Global Default.
    """
    return _resolve_with_baseline_fallback(
        db,
        lambda: MasterDataService.resolve_options(
            db=db,
            category=category.value,
            tenant_id=tenant_id,
            project_id=project_id,
            include_inactive=include_inactive,
        ),
    )


@router.get(
    "/options/raw",
    response_model=List[MasterDataOptionResponse],
    summary="List raw unmerged master data options"
)
def list_raw_master_data_options(
    category: Optional[MasterDataCategory] = Query(None),
    project_id: Optional[UUID] = Query(None),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "master_data:read", "master_data:manage")),
    db: Session = Depends(get_db),
):
    """
    Returns raw configuration rows for administrative settings management.
    """
    return _resolve_with_baseline_fallback(
        db,
        lambda: MasterDataService.list_raw_options(
            db=db,
            category=category.value if category else None,
            tenant_id=tenant_id,
            project_id=project_id,
            current_user=current_user,
        ),
    )


@router.get(
    "/options/effective",
    response_model=List[MasterDataOptionResponse],
    summary="List effective resolved master data options for current tenant"
)
def list_effective_master_data_options(
    category: Optional[MasterDataCategory] = Query(None),
    project_id: Optional[UUID] = Query(None),
    include_inactive: bool = Query(False),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "master_data:read", "master_data:manage")),
    db: Session = Depends(get_db),
):
    return _resolve_with_baseline_fallback(
        db,
        lambda: MasterDataService.resolve_effective_options(
            db=db,
            tenant_id=tenant_id,
            category=category.value if category else None,
            project_id=project_id,
            include_inactive=include_inactive,
        ),
    )


@router.post(
    "/options/restore-defaults",
    response_model=MasterDataRestoreResponse,
    summary="Restore hidden global master data options for current tenant"
)
def restore_default_master_data_options(
    category: Optional[MasterDataCategory] = Query(None),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "master_data:update", "master_data:manage")),
    db: Session = Depends(get_db),
):
    return MasterDataService.restore_defaults(
        db=db,
        tenant_id=tenant_id,
        category=category.value if category else None,
    )


@router.get(
    "/options/{option_id}",
    response_model=MasterDataOptionResponse,
    summary="Get single master data option by ID"
)
def get_master_data_option(
    option_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "master_data:read", "master_data:manage")),
    db: Session = Depends(get_db),
):
    opt = MasterDataService.get_option_by_id(db=db, option_id=option_id)
    if opt.tenant_id is not None and opt.tenant_id != tenant_id and not current_user.is_platform_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cross-tenant access forbidden")
    return opt


@router.post(
    "/options",
    response_model=MasterDataOptionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create master data option"
)
def create_master_data_option(
    data: MasterDataOptionCreate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "master_data:create", "master_data:manage")),
    db: Session = Depends(get_db),
):
    """
    Creates a new master data option.
    - Tenant users create tenant-level options (or project overrides if project_id is set).
    - Platform admins can create global defaults.
    """
    return MasterDataService.create_option(
        db=db,
        data=data,
        current_user=current_user,
        tenant_id=tenant_id if not current_user.is_platform_admin else (data.project_id and tenant_id),
    )


@router.put(
    "/options/{option_id}",
    response_model=MasterDataOptionResponse,
    summary="Update master data option"
)
def update_master_data_option(
    option_id: UUID,
    data: MasterDataOptionUpdate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "master_data:update", "master_data:manage")),
    db: Session = Depends(get_db),
):
    return MasterDataService.update_option(
        db=db,
        option_id=option_id,
        data=data,
        current_user=current_user,
    )


@router.put(
    "/options/{option_id}/customize",
    response_model=MasterDataOptionResponse,
    summary="Update tenant option or create tenant override for a global default option"
)
def customize_master_data_option(
    option_id: UUID,
    data: MasterDataOptionUpdate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "master_data:update", "master_data:manage")),
    db: Session = Depends(get_db),
):
    return MasterDataService.customize_option(
        db=db,
        option_id=option_id,
        data=data,
        current_user=current_user,
        tenant_id=tenant_id,
    )


@router.delete(
    "/options/{option_id}",
    response_model=MasterDataDeleteResponse,
    summary="Delete custom option or hide global default option for current tenant"
)
def delete_master_data_option(
    option_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "master_data:delete", "master_data:update", "master_data:manage")),
    db: Session = Depends(get_db),
):
    return MasterDataService.delete_option(
        db=db,
        option_id=option_id,
        current_user=current_user,
        tenant_id=tenant_id,
    )


@router.patch(
    "/options/{option_id}/toggle-active",
    response_model=MasterDataOptionResponse,
    summary="Toggle active state of master data option"
)
def toggle_master_data_option_active(
    option_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "master_data:update", "master_data:manage")),
    db: Session = Depends(get_db),
):
    return MasterDataService.toggle_option_active(
        db=db,
        option_id=option_id,
        current_user=current_user,
    )


# ==========================================
# Dynamic Field Definitions Endpoints
# ==========================================

@router.get(
    "/fields",
    response_model=List[FieldDefinitionResponse],
    summary="Resolve custom field definitions with 3-tier fallback"
)
def resolve_field_definitions(
    entity_type: EntityType = Query(..., description="Entity type ('ISSUE', 'BUG', 'TEST_CASE')"),
    project_id: Optional[UUID] = Query(None, description="Project ID for project-level overrides"),
    include_inactive: bool = Query(False, description="Include deactivated fields"),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_active_role),
    db: Session = Depends(get_db),
):
    return FieldDefinitionService.resolve_fields(
        db=db,
        entity_type=entity_type.value,
        tenant_id=tenant_id,
        project_id=project_id,
        include_inactive=include_inactive,
    )


@router.get(
    "/fields/raw",
    response_model=List[FieldDefinitionResponse],
    summary="List raw unmerged field definitions"
)
def list_raw_field_definitions(
    entity_type: Optional[EntityType] = Query(None),
    project_id: Optional[UUID] = Query(None),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "master_data:read", "master_data:manage")),
    db: Session = Depends(get_db),
):
    return FieldDefinitionService.list_raw_fields(
        db=db,
        entity_type=entity_type.value if entity_type else None,
        tenant_id=tenant_id,
        project_id=project_id,
        current_user=current_user,
    )


@router.get(
    "/fields/{field_id}",
    response_model=FieldDefinitionResponse,
    summary="Get single field definition by ID"
)
def get_field_definition(
    field_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "master_data:read", "master_data:manage")),
    db: Session = Depends(get_db),
):
    field = FieldDefinitionService.get_field_by_id(db=db, field_id=field_id)
    if field.tenant_id is not None and field.tenant_id != tenant_id and not current_user.is_platform_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cross-tenant access forbidden")
    return field


@router.post(
    "/fields",
    response_model=FieldDefinitionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create custom field definition"
)
def create_field_definition(
    data: FieldDefinitionCreate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "master_data:create", "master_data:manage")),
    db: Session = Depends(get_db),
):
    return FieldDefinitionService.create_field(
        db=db,
        data=data,
        current_user=current_user,
        tenant_id=tenant_id if not current_user.is_platform_admin else (data.project_id and tenant_id),
    )


@router.put(
    "/fields/{field_id}",
    response_model=FieldDefinitionResponse,
    summary="Update custom field definition"
)
def update_field_definition(
    field_id: UUID,
    data: FieldDefinitionUpdate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "master_data:update", "master_data:manage")),
    db: Session = Depends(get_db),
):
    return FieldDefinitionService.update_field(
        db=db,
        field_id=field_id,
        data=data,
        current_user=current_user,
    )


@router.patch(
    "/fields/{field_id}/toggle-active",
    response_model=FieldDefinitionResponse,
    summary="Toggle active state of field definition"
)
def toggle_field_definition_active(
    field_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "master_data:update", "master_data:manage")),
    db: Session = Depends(get_db),
):
    return FieldDefinitionService.toggle_field_active(
        db=db,
        field_id=field_id,
        current_user=current_user,
    )


@router.delete(
    "/fields/{field_id}",
    response_model=FieldDefinitionDeleteResponse,
    summary="Delete custom field definition or hide global field for current tenant"
)
def delete_field_definition(
    field_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "master_data:delete", "master_data:update", "master_data:manage")),
    db: Session = Depends(get_db),
):
    return FieldDefinitionService.delete_field(
        db=db,
        field_id=field_id,
        current_user=current_user,
        tenant_id=tenant_id,
    )


@router.post(
    "/fields/validate",
    response_model=CustomFieldValidationResult,
    summary="Validate custom field values against active field definitions"
)
def validate_custom_field_values(
    payload: CustomFieldValuesValidationRequest,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_active_role),
    db: Session = Depends(get_db),
):
    return FieldDefinitionService.validate_custom_field_values(
        db=db,
        entity_type=payload.entity_type.value,
        values=payload.values,
        tenant_id=tenant_id,
        project_id=payload.project_id,
    )
