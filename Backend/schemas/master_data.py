from enum import Enum
from typing import Optional, Any, Dict, List
from uuid import UUID
from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, field_validator
import re


class MasterDataCategory(str, Enum):
    ISSUE_TYPE = "ISSUE_TYPE"
    PRIORITY = "PRIORITY"
    SEVERITY = "SEVERITY"
    TEST_STATUS = "TEST_STATUS"
    EXECUTION_TYPE = "EXECUTION_TYPE"


class FieldType(str, Enum):
    STRING = "STRING"
    INTEGER = "INTEGER"
    DECIMAL = "DECIMAL"
    BOOLEAN = "BOOLEAN"
    DATE = "DATE"
    SINGLE_SELECT = "SINGLE_SELECT"
    MULTI_SELECT = "MULTI_SELECT"
    URL = "URL"


class EntityType(str, Enum):
    ISSUE = "ISSUE"
    BUG = "BUG"
    TEST_CASE = "TEST_CASE"


# ==========================================
# Master Data Option Schemas
# ==========================================

class MasterDataOptionBase(BaseModel):
    category: MasterDataCategory
    code: str = Field(..., min_length=1, max_length=50)
    display_name: str = Field(..., min_length=1, max_length=100)
    color_hex: Optional[str] = Field(None, max_length=7)
    icon: Optional[str] = Field(None, max_length=50)
    sort_order: int = Field(0, ge=0)
    metadata: Optional[Dict[str, Any]] = Field(default_factory=dict)

    @field_validator("code")
    @classmethod
    def validate_code(cls, v: str) -> str:
        clean = v.strip().upper()
        if not re.match(r"^[A-Z0-9_-]+$", clean):
            raise ValueError("Option code must consist of uppercase alphanumeric characters, hyphens or underscores")
        return clean

    @field_validator("color_hex")
    @classmethod
    def validate_color_hex(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        clean = v.strip()
        if not re.match(r"^#[0-9A-Fa-f]{6}$", clean):
            raise ValueError("color_hex must be a valid 6-character hex color (e.g. #FF0000)")
        return clean.upper()


class MasterDataOptionCreate(MasterDataOptionBase):
    project_id: Optional[UUID] = None


class MasterDataOptionUpdate(BaseModel):
    display_name: Optional[str] = Field(None, min_length=1, max_length=100)
    color_hex: Optional[str] = Field(None, max_length=7)
    icon: Optional[str] = Field(None, max_length=50)
    sort_order: Optional[int] = Field(None, ge=0)
    is_active: Optional[bool] = None
    metadata: Optional[Dict[str, Any]] = None

    @field_validator("color_hex")
    @classmethod
    def validate_color_hex(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        clean = v.strip()
        if not re.match(r"^#[0-9A-Fa-f]{6}$", clean):
            raise ValueError("color_hex must be a valid 6-character hex color (e.g. #FF0000)")
        return clean.upper()


class MasterDataOptionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: UUID
    tenant_id: Optional[UUID] = None
    project_id: Optional[UUID] = None
    category: str
    code: str
    display_name: str
    color_hex: Optional[str] = None
    icon: Optional[str] = None
    sort_order: int
    is_system: bool
    is_active: bool
    metadata: Dict[str, Any] = Field(default_factory=dict, validation_alias="metadata_")
    created_at: datetime
    updated_at: datetime


# ==========================================
# Field Definition Schemas
# ==========================================

class FieldDefinitionBase(BaseModel):
    entity_type: EntityType
    field_key: str = Field(..., min_length=2, max_length=50)
    field_label: str = Field(..., min_length=1, max_length=100)
    field_type: FieldType
    is_required: bool = False
    default_value: Optional[Any] = None
    validation_rules: Optional[Dict[str, Any]] = Field(default_factory=dict)
    sort_order: int = Field(0, ge=0)

    @field_validator("field_key")
    @classmethod
    def validate_field_key(cls, v: str) -> str:
        clean = v.strip().lower()
        if not re.match(r"^[a-z][a-z0-9_]{1,49}$", clean):
            raise ValueError("field_key must start with a lowercase letter and contain only lowercase letters, numbers, and underscores (e.g. browser_version)")
        return clean

    @field_validator("validation_rules")
    @classmethod
    def validate_rules(cls, v: Optional[Dict[str, Any]]) -> Dict[str, Any]:
        rules = v or {}
        # Ensure rules do not contain executable or illegal keys
        allowed_rule_keys = {
            "min", "max", "min_length", "max_length", "regex_pattern",
            "allowed_options", "multiple_of", "description"
        }
        for k in rules:
            if k not in allowed_rule_keys:
                raise ValueError(f"Unsupported validation rule key '{k}'. Allowed keys: {sorted(allowed_rule_keys)}")
        return rules


class FieldDefinitionCreate(FieldDefinitionBase):
    project_id: Optional[UUID] = None


class FieldDefinitionUpdate(BaseModel):
    field_label: Optional[str] = Field(None, min_length=1, max_length=100)
    is_required: Optional[bool] = None
    is_active: Optional[bool] = None
    default_value: Optional[Any] = None
    validation_rules: Optional[Dict[str, Any]] = None
    sort_order: Optional[int] = Field(None, ge=0)

    @field_validator("validation_rules")
    @classmethod
    def validate_rules(cls, v: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
        if v is None:
            return None
        allowed_rule_keys = {
            "min", "max", "min_length", "max_length", "regex_pattern",
            "allowed_options", "multiple_of", "description"
        }
        for k in v:
            if k not in allowed_rule_keys:
                raise ValueError(f"Unsupported validation rule key '{k}'. Allowed keys: {sorted(allowed_rule_keys)}")
        return v


class FieldDefinitionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: UUID
    tenant_id: Optional[UUID] = None
    project_id: Optional[UUID] = None
    entity_type: str
    field_key: str
    field_label: str
    field_type: str
    is_required: bool
    is_active: bool
    default_value: Optional[Any] = None
    validation_rules: Dict[str, Any] = Field(default_factory=dict)
    sort_order: int
    created_at: datetime
    updated_at: datetime


# ==========================================
# Validation Payloads
# ==========================================

class CustomFieldValuesValidationRequest(BaseModel):
    entity_type: EntityType
    project_id: Optional[UUID] = None
    values: Dict[str, Any]


class CustomFieldValidationResult(BaseModel):
    is_valid: bool
    errors: Dict[str, str] = Field(default_factory=dict)


class MasterDataDeleteResponse(BaseModel):
    action: str
    message: str
    option_id: UUID


class MasterDataRestoreResponse(BaseModel):
    restored_count: int
    message: str


class FieldDefinitionDeleteResponse(BaseModel):
    action: str
    message: str
    field_id: UUID
