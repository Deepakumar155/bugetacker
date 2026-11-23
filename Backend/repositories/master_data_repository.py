from typing import Optional, List, Dict
from uuid import UUID
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_

from models.master_data import MasterDataOption, FieldDefinition
from schemas.master_data import (
    MasterDataOptionCreate,
    MasterDataOptionUpdate,
    FieldDefinitionCreate,
    FieldDefinitionUpdate,
)


class MasterDataRepository:
    @staticmethod
    def get_by_id(db: Session, option_id: UUID) -> Optional[MasterDataOption]:
        return db.query(MasterDataOption).filter(MasterDataOption.id == option_id).first()

    @staticmethod
    def get_by_scope_and_code(
        db: Session,
        category: str,
        code: str,
        tenant_id: Optional[UUID] = None,
        project_id: Optional[UUID] = None,
    ) -> Optional[MasterDataOption]:
        query = db.query(MasterDataOption).filter(
            MasterDataOption.category == category,
            MasterDataOption.code == code,
        )
        if tenant_id is None:
            query = query.filter(MasterDataOption.tenant_id.is_(None))
        else:
            query = query.filter(MasterDataOption.tenant_id == tenant_id)

        if project_id is None:
            query = query.filter(MasterDataOption.project_id.is_(None))
        else:
            query = query.filter(MasterDataOption.project_id == project_id)

        return query.first()

    @staticmethod
    def resolve_options(
        db: Session,
        category: str,
        tenant_id: Optional[UUID] = None,
        project_id: Optional[UUID] = None,
        include_inactive: bool = False,
    ) -> List[MasterDataOption]:
        """
        Resolves master data options using the 3-tier fallback hierarchy:
        Project Override (Tier 3) > Tenant Config (Tier 2) > Global Default (Tier 1).
        If an option is shadowed with is_active=False, it is excluded (unless include_inactive=True).
        """
        # Scope filter conditions
        scope_conditions = [
            # Tier 1: Global defaults
            and_(MasterDataOption.tenant_id.is_(None), MasterDataOption.project_id.is_(None))
        ]

        if tenant_id is not None:
            # Tier 2: Tenant-level configuration
            scope_conditions.append(
                and_(MasterDataOption.tenant_id == tenant_id, MasterDataOption.project_id.is_(None))
            )

        if tenant_id is not None and project_id is not None:
            # Tier 3: Project-level overrides
            scope_conditions.append(
                and_(MasterDataOption.tenant_id == tenant_id, MasterDataOption.project_id == project_id)
            )

        candidates = (
            db.query(MasterDataOption)
            .filter(
                MasterDataOption.category == category,
                or_(*scope_conditions)
            )
            .all()
        )

        # Precedence resolution grouped by code
        resolved_by_code: Dict[str, MasterDataOption] = {}

        for opt in candidates:
            code = opt.code
            current_best = resolved_by_code.get(code)

            if current_best is None:
                resolved_by_code[code] = opt
            else:
                # Rank: Project (3) > Tenant (2) > Global (1)
                rank_opt = 3 if opt.project_id is not None else (2 if opt.tenant_id is not None else 1)
                rank_best = 3 if current_best.project_id is not None else (2 if current_best.tenant_id is not None else 1)

                if rank_opt > rank_best:
                    resolved_by_code[code] = opt

        # Filter active state and order
        results = list(resolved_by_code.values())
        if not include_inactive:
            results = [r for r in results if r.is_active]

        results.sort(key=lambda x: (x.sort_order, x.display_name.lower()))
        return results

    @staticmethod
    def list_raw_options(
        db: Session,
        category: Optional[str] = None,
        tenant_id: Optional[UUID] = None,
        project_id: Optional[UUID] = None,
        include_global: bool = True,
    ) -> List[MasterDataOption]:
        query = db.query(MasterDataOption)

        if category:
            query = query.filter(MasterDataOption.category == category)

        scope_filters = []
        if include_global:
            scope_filters.append(
                and_(MasterDataOption.tenant_id.is_(None), MasterDataOption.project_id.is_(None))
            )
        if tenant_id:
            if project_id:
                scope_filters.append(
                    and_(MasterDataOption.tenant_id == tenant_id, MasterDataOption.project_id == project_id)
                )
            else:
                scope_filters.append(MasterDataOption.tenant_id == tenant_id)

        if scope_filters:
            query = query.filter(or_(*scope_filters))

        return query.order_by(MasterDataOption.category, MasterDataOption.sort_order, MasterDataOption.code).all()

    @staticmethod
    def create_option(
        db: Session,
        option_data: MasterDataOptionCreate,
        tenant_id: Optional[UUID] = None,
        is_system: bool = False,
    ) -> MasterDataOption:
        option = MasterDataOption(
            tenant_id=tenant_id,
            project_id=option_data.project_id,
            category=option_data.category.value,
            code=option_data.code,
            display_name=option_data.display_name,
            color_hex=option_data.color_hex,
            icon=option_data.icon,
            sort_order=option_data.sort_order,
            is_system=is_system,
            is_active=True,
            metadata_=option_data.metadata or {},
        )
        db.add(option)
        db.commit()
        db.refresh(option)
        return option

    @staticmethod
    def update_option(
        db: Session,
        option: MasterDataOption,
        update_data: MasterDataOptionUpdate,
    ) -> MasterDataOption:
        if update_data.display_name is not None:
            option.display_name = update_data.display_name
        if update_data.color_hex is not None:
            option.color_hex = update_data.color_hex
        if update_data.icon is not None:
            option.icon = update_data.icon
        if update_data.sort_order is not None:
            option.sort_order = update_data.sort_order
        if update_data.is_active is not None:
            option.is_active = update_data.is_active
        if update_data.metadata is not None:
            option.metadata_ = update_data.metadata

        db.commit()
        db.refresh(option)
        return option

    @staticmethod
    def delete_option(db: Session, option: MasterDataOption) -> None:
        db.delete(option)
        db.commit()


class FieldDefinitionRepository:
    @staticmethod
    def get_by_id(db: Session, field_id: UUID) -> Optional[FieldDefinition]:
        return db.query(FieldDefinition).filter(FieldDefinition.id == field_id).first()

    @staticmethod
    def get_by_scope_and_key(
        db: Session,
        entity_type: str,
        field_key: str,
        tenant_id: Optional[UUID] = None,
        project_id: Optional[UUID] = None,
    ) -> Optional[FieldDefinition]:
        query = db.query(FieldDefinition).filter(
            FieldDefinition.entity_type == entity_type,
            FieldDefinition.field_key == field_key,
        )
        if tenant_id is None:
            query = query.filter(FieldDefinition.tenant_id.is_(None))
        else:
            query = query.filter(FieldDefinition.tenant_id == tenant_id)

        if project_id is None:
            query = query.filter(FieldDefinition.project_id.is_(None))
        else:
            query = query.filter(FieldDefinition.project_id == project_id)

        return query.first()

    @staticmethod
    def resolve_fields(
        db: Session,
        entity_type: str,
        tenant_id: Optional[UUID] = None,
        project_id: Optional[UUID] = None,
        include_inactive: bool = False,
    ) -> List[FieldDefinition]:
        """
        Resolves custom fields for an entity using the 3-tier hierarchy:
        Project Override (Tier 3) > Tenant Config (Tier 2) > Global Base (Tier 1).
        """
        scope_conditions = [
            and_(FieldDefinition.tenant_id.is_(None), FieldDefinition.project_id.is_(None))
        ]

        if tenant_id is not None:
            scope_conditions.append(
                and_(FieldDefinition.tenant_id == tenant_id, FieldDefinition.project_id.is_(None))
            )

        if tenant_id is not None and project_id is not None:
            scope_conditions.append(
                and_(FieldDefinition.tenant_id == tenant_id, FieldDefinition.project_id == project_id)
            )

        candidates = (
            db.query(FieldDefinition)
            .filter(
                FieldDefinition.entity_type == entity_type,
                or_(*scope_conditions)
            )
            .all()
        )

        resolved_by_key: Dict[str, FieldDefinition] = {}
        for fd in candidates:
            key = fd.field_key
            current_best = resolved_by_key.get(key)
            if current_best is None:
                resolved_by_key[key] = fd
            else:
                rank_fd = 3 if fd.project_id is not None else (2 if fd.tenant_id is not None else 1)
                rank_best = 3 if current_best.project_id is not None else (2 if current_best.tenant_id is not None else 1)
                if rank_fd > rank_best:
                    resolved_by_key[key] = fd

        results = list(resolved_by_key.values())
        if not include_inactive:
            results = [r for r in results if r.is_active]

        results.sort(key=lambda x: (x.sort_order, x.field_label.lower()))
        return results

    @staticmethod
    def list_raw_fields(
        db: Session,
        entity_type: Optional[str] = None,
        tenant_id: Optional[UUID] = None,
        project_id: Optional[UUID] = None,
        include_global: bool = True,
    ) -> List[FieldDefinition]:
        query = db.query(FieldDefinition)
        if entity_type:
            query = query.filter(FieldDefinition.entity_type == entity_type)

        scope_filters = []
        if include_global:
            scope_filters.append(
                and_(FieldDefinition.tenant_id.is_(None), FieldDefinition.project_id.is_(None))
            )
        if tenant_id:
            if project_id:
                scope_filters.append(
                    and_(FieldDefinition.tenant_id == tenant_id, FieldDefinition.project_id == project_id)
                )
            else:
                scope_filters.append(FieldDefinition.tenant_id == tenant_id)

        if scope_filters:
            query = query.filter(or_(*scope_filters))

        return query.order_by(FieldDefinition.entity_type, FieldDefinition.sort_order, FieldDefinition.field_key).all()

    @staticmethod
    def create_field(
        db: Session,
        field_data: FieldDefinitionCreate,
        tenant_id: Optional[UUID] = None,
    ) -> FieldDefinition:
        field_def = FieldDefinition(
            tenant_id=tenant_id,
            project_id=field_data.project_id,
            entity_type=field_data.entity_type.value,
            field_key=field_data.field_key,
            field_label=field_data.field_label,
            field_type=field_data.field_type.value,
            is_required=field_data.is_required,
            is_active=True,
            default_value=field_data.default_value,
            validation_rules=field_data.validation_rules or {},
            sort_order=field_data.sort_order,
        )
        db.add(field_def)
        db.commit()
        db.refresh(field_def)
        return field_def

    @staticmethod
    def update_field(
        db: Session,
        field: FieldDefinition,
        update_data: FieldDefinitionUpdate,
    ) -> FieldDefinition:
        if update_data.field_label is not None:
            field.field_label = update_data.field_label
        if update_data.is_required is not None:
            field.is_required = update_data.is_required
        if update_data.is_active is not None:
            field.is_active = update_data.is_active
        if update_data.default_value is not None:
            field.default_value = update_data.default_value
        if update_data.validation_rules is not None:
            field.validation_rules = update_data.validation_rules
        if update_data.sort_order is not None:
            field.sort_order = update_data.sort_order

        db.commit()
        db.refresh(field)
        return field

    @staticmethod
    def delete_field(db: Session, field: FieldDefinition) -> None:
        db.delete(field)
        db.commit()
