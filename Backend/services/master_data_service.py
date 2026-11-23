from typing import Optional, List, Dict, Any
from uuid import UUID
from datetime import date
import re
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from models.user import User
from models.master_data import MasterDataOption, FieldDefinition
from schemas.master_data import (
    MasterDataOptionCreate,
    MasterDataOptionUpdate,
    FieldDefinitionCreate,
    FieldDefinitionUpdate,
    CustomFieldValidationResult,
)
from repositories.master_data_repository import (
    MasterDataRepository,
    FieldDefinitionRepository,
)


class MasterDataService:
    @staticmethod
    def resolve_options(
        db: Session,
        category: str,
        tenant_id: Optional[UUID] = None,
        project_id: Optional[UUID] = None,
        include_inactive: bool = False,
    ) -> List[MasterDataOption]:
        return MasterDataRepository.resolve_options(
            db=db,
            category=category,
            tenant_id=tenant_id,
            project_id=project_id,
            include_inactive=include_inactive,
        )

    @staticmethod
    def list_raw_options(
        db: Session,
        category: Optional[str] = None,
        tenant_id: Optional[UUID] = None,
        project_id: Optional[UUID] = None,
        current_user: Optional[User] = None,
    ) -> List[MasterDataOption]:
        # Platform admin can view all, tenant user views only global + own tenant
        effective_tenant_id = None if (current_user and current_user.is_platform_admin and not tenant_id) else tenant_id
        return MasterDataRepository.list_raw_options(
            db=db,
            category=category,
            tenant_id=effective_tenant_id,
            project_id=project_id,
            include_global=True,
        )

    @staticmethod
    def get_option_by_id(db: Session, option_id: UUID) -> MasterDataOption:
        option = MasterDataRepository.get_by_id(db, option_id)
        if not option:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Master data option {option_id} not found"
            )
        return option

    @staticmethod
    def create_option(
        db: Session,
        data: MasterDataOptionCreate,
        current_user: User,
        tenant_id: Optional[UUID] = None,
    ) -> MasterDataOption:
        # Global option creation restricted to platform admin
        target_tenant_id = tenant_id if not current_user.is_platform_admin else (tenant_id or None)

        if target_tenant_id is None and not current_user.is_platform_admin:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only Platform Administrators can create global master data options"
            )

        # Check uniqueness within the target scope
        existing = MasterDataRepository.get_by_scope_and_code(
            db=db,
            category=data.category.value,
            code=data.code,
            tenant_id=target_tenant_id,
            project_id=data.project_id,
        )
        if existing:
            scope_desc = "project override" if data.project_id else ("tenant option" if target_tenant_id else "global default")
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Master data option with code '{data.code}' already exists as a {scope_desc}"
            )

        return MasterDataRepository.create_option(
            db=db,
            option_data=data,
            tenant_id=target_tenant_id,
            is_system=False,
        )

    @staticmethod
    def update_option(
        db: Session,
        option_id: UUID,
        data: MasterDataOptionUpdate,
        current_user: User,
    ) -> MasterDataOption:
        option = MasterDataService.get_option_by_id(db, option_id)

        # Global options cannot be edited by tenant users
        if option.tenant_id is None:
            if not current_user.is_platform_admin:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Cannot modify a global master data option. Create a tenant-level or project-level override instead."
                )
        else:
            # Tenant isolation check
            if not current_user.is_platform_admin and option.tenant_id != current_user.tenant_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Cross-tenant modification forbidden"
                )

        return MasterDataRepository.update_option(db, option, data)

    @staticmethod
    def toggle_option_active(
        db: Session,
        option_id: UUID,
        current_user: User,
    ) -> MasterDataOption:
        option = MasterDataService.get_option_by_id(db, option_id)

        if option.tenant_id is None and not current_user.is_platform_admin:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cannot deactivate a global system option directly. Create a deactivated tenant override instead."
            )

        if option.tenant_id is not None and not current_user.is_platform_admin and option.tenant_id != current_user.tenant_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cross-tenant modification forbidden"
            )

        return MasterDataRepository.update_option(
            db=db,
            option=option,
            update_data=MasterDataOptionUpdate(is_active=not option.is_active)
        )


class FieldDefinitionService:
    @staticmethod
    def resolve_fields(
        db: Session,
        entity_type: str,
        tenant_id: Optional[UUID] = None,
        project_id: Optional[UUID] = None,
        include_inactive: bool = False,
    ) -> List[FieldDefinition]:
        return FieldDefinitionRepository.resolve_fields(
            db=db,
            entity_type=entity_type,
            tenant_id=tenant_id,
            project_id=project_id,
            include_inactive=include_inactive,
        )

    @staticmethod
    def list_raw_fields(
        db: Session,
        entity_type: Optional[str] = None,
        tenant_id: Optional[UUID] = None,
        project_id: Optional[UUID] = None,
        current_user: Optional[User] = None,
    ) -> List[FieldDefinition]:
        effective_tenant_id = None if (current_user and current_user.is_platform_admin and not tenant_id) else tenant_id
        return FieldDefinitionRepository.list_raw_fields(
            db=db,
            entity_type=entity_type,
            tenant_id=effective_tenant_id,
            project_id=project_id,
            include_global=True,
        )

    @staticmethod
    def get_field_by_id(db: Session, field_id: UUID) -> FieldDefinition:
        field = FieldDefinitionRepository.get_by_id(db, field_id)
        if not field:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Field definition {field_id} not found"
            )
        return field

    @staticmethod
    def create_field(
        db: Session,
        data: FieldDefinitionCreate,
        current_user: User,
        tenant_id: Optional[UUID] = None,
    ) -> FieldDefinition:
        target_tenant_id = tenant_id if not current_user.is_platform_admin else (tenant_id or None)

        if target_tenant_id is None and not current_user.is_platform_admin:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only Platform Administrators can create global field definitions"
            )

        existing = FieldDefinitionRepository.get_by_scope_and_key(
            db=db,
            entity_type=data.entity_type.value,
            field_key=data.field_key,
            tenant_id=target_tenant_id,
            project_id=data.project_id,
        )
        if existing:
            scope_desc = "project override" if data.project_id else ("tenant field" if target_tenant_id else "global field")
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Field definition with key '{data.field_key}' already exists as a {scope_desc}"
            )

        return FieldDefinitionRepository.create_field(
            db=db,
            field_data=data,
            tenant_id=target_tenant_id,
        )

    @staticmethod
    def update_field(
        db: Session,
        field_id: UUID,
        data: FieldDefinitionUpdate,
        current_user: User,
    ) -> FieldDefinition:
        field = FieldDefinitionService.get_field_by_id(db, field_id)

        if field.tenant_id is None and not current_user.is_platform_admin:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cannot modify a global field definition. Create a tenant-level or project-level override instead."
            )

        if field.tenant_id is not None and not current_user.is_platform_admin and field.tenant_id != current_user.tenant_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cross-tenant modification forbidden"
            )

        return FieldDefinitionRepository.update_field(db, field, data)

    @staticmethod
    def toggle_field_active(
        db: Session,
        field_id: UUID,
        current_user: User,
    ) -> FieldDefinition:
        field = FieldDefinitionService.get_field_by_id(db, field_id)

        if field.tenant_id is None and not current_user.is_platform_admin:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cannot deactivate a global field definition directly. Create a deactivated tenant override instead."
            )

        if field.tenant_id is not None and not current_user.is_platform_admin and field.tenant_id != current_user.tenant_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cross-tenant modification forbidden"
            )

        return FieldDefinitionRepository.update_field(
            db=db,
            field=field,
            update_data=FieldDefinitionUpdate(is_active=not field.is_active)
        )

    @staticmethod
    def validate_custom_field_values(
        db: Session,
        entity_type: str,
        values: Dict[str, Any],
        tenant_id: Optional[UUID] = None,
        project_id: Optional[UUID] = None,
    ) -> CustomFieldValidationResult:
        """
        Validates custom field values against resolved active field definitions.
        """
        active_fields = FieldDefinitionRepository.resolve_fields(
            db=db,
            entity_type=entity_type,
            tenant_id=tenant_id,
            project_id=project_id,
            include_inactive=False,
        )

        errors: Dict[str, str] = {}
        fields_by_key = {f.field_key: f for f in active_fields}

        # Check required fields
        for f in active_fields:
            if f.is_required:
                val = values.get(f.field_key)
                if val is None or val == "" or val == []:
                    errors[f.field_key] = f"Field '{f.field_label}' is required"

        # Validate types and rules
        for key, val in values.items():
            if val is None:
                continue

            field_def = fields_by_key.get(key)
            if not field_def:
                # Disallow arbitrary unconfigured keys
                errors[key] = f"Unknown or inactive field '{key}' for entity {entity_type}"
                continue

            rules = field_def.validation_rules or {}
            ftype = field_def.field_type

            # Type & Rule validation
            if ftype == "STRING":
                if not isinstance(val, str):
                    errors[key] = f"Expected string, got {type(val).__name__}"
                else:
                    min_l = rules.get("min_length")
                    max_l = rules.get("max_length")
                    pat = rules.get("regex_pattern")
                    if min_l is not None and len(val) < min_l:
                        errors[key] = f"Length must be at least {min_l}"
                    if max_l is not None and len(val) > max_l:
                        errors[key] = f"Length must be at most {max_l}"
                    if pat and not re.search(pat, val):
                        errors[key] = f"Value does not match required pattern"

            elif ftype == "INTEGER":
                if not isinstance(val, int) or isinstance(val, bool):
                    errors[key] = f"Expected integer, got {type(val).__name__}"
                else:
                    if rules.get("min") is not None and val < rules["min"]:
                        errors[key] = f"Value must be >= {rules['min']}"
                    if rules.get("max") is not None and val > rules["max"]:
                        errors[key] = f"Value must be <= {rules['max']}"

            elif ftype == "DECIMAL":
                if not isinstance(val, (int, float)) or isinstance(val, bool):
                    errors[key] = f"Expected decimal number, got {type(val).__name__}"
                else:
                    if rules.get("min") is not None and val < rules["min"]:
                        errors[key] = f"Value must be >= {rules['min']}"
                    if rules.get("max") is not None and val > rules["max"]:
                        errors[key] = f"Value must be <= {rules['max']}"

            elif ftype == "BOOLEAN":
                if not isinstance(val, bool):
                    errors[key] = f"Expected boolean, got {type(val).__name__}"

            elif ftype == "DATE":
                if not isinstance(val, str):
                    errors[key] = "Expected ISO date string (YYYY-MM-DD)"
                else:
                    try:
                        date.fromisoformat(val)
                    except ValueError:
                        errors[key] = "Invalid date format, expected YYYY-MM-DD"

            elif ftype == "SINGLE_SELECT":
                allowed = rules.get("allowed_options") or []
                if str(val) not in allowed:
                    errors[key] = f"Option '{val}' is not in permitted options: {allowed}"

            elif ftype == "MULTI_SELECT":
                allowed = rules.get("allowed_options") or []
                if not isinstance(val, list):
                    errors[key] = "Expected list of options"
                else:
                    invalid_items = [item for item in val if str(item) not in allowed]
                    if invalid_items:
                        errors[key] = f"Invalid options {invalid_items}. Permitted options: {allowed}"

            elif ftype == "URL":
                if not isinstance(val, str) or not re.match(r"^https?://[^\s/$.?#].[^\s]*$", val):
                    errors[key] = "Value must be a valid HTTP/HTTPS URL"

        return CustomFieldValidationResult(
            is_valid=len(errors) == 0,
            errors=errors,
        )
