"""
Pydantic schemas for Configurable Scheduled Reports & Snapshots.
"""
from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

ReportSectionKey = Literal[
    "bugs_summary",
    "test_cases_summary",
    "test_execution",
    "sla_compliance",
    "timesheets",
    "projects_overview",
]

ReportComparisonKey = Literal[
    "bugs_created_vs_resolved",
    "test_pass_vs_fail",
    "sla_met_vs_breached",
    "estimated_vs_actual_hours",
    "bugs_vs_issues",
    "previous_period",
    "project_vs_project",
]

ReportFrequency = Literal["MANUAL", "DAILY", "WEEKLY", "MONTHLY"]
ReportRecipientType = Literal["NONE", "USER", "ROLE"]


class ReportConfigBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = None
    project_ids: List[UUID] = Field(default_factory=list)
    included_sections: List[ReportSectionKey] = Field(default_factory=list)
    comparisons: List[ReportComparisonKey] = Field(default_factory=list)
    date_range_days: Optional[int] = Field(7, ge=1, le=365)
    frequency: ReportFrequency = "MANUAL"
    schedule_day: Optional[int] = Field(None, ge=0, le=28)
    schedule_time: str = Field("09:00", pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    recipient_type: ReportRecipientType = "NONE"
    recipient_user_id: Optional[UUID] = None
    recipient_role_id: Optional[UUID] = None
    is_active: bool = True

    @model_validator(mode="after")
    def validate_config(self):
        if not self.included_sections and not self.comparisons:
            raise ValueError("Select at least one report section or comparison block")
        if self.recipient_type == "USER" and not self.recipient_user_id:
            raise ValueError("recipient_user_id is required when recipient_type is USER")
        if self.recipient_type == "ROLE" and not self.recipient_role_id:
            raise ValueError("recipient_role_id is required when recipient_type is ROLE")
        return self


class ReportConfigCreate(ReportConfigBase):
    pass


class ReportConfigUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=200)
    description: Optional[str] = None
    project_ids: Optional[List[UUID]] = None
    included_sections: Optional[List[ReportSectionKey]] = None
    comparisons: Optional[List[ReportComparisonKey]] = None
    date_range_days: Optional[int] = Field(None, ge=1, le=365)
    frequency: Optional[ReportFrequency] = None
    schedule_day: Optional[int] = Field(None, ge=0, le=28)
    schedule_time: Optional[str] = Field(None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    recipient_type: Optional[ReportRecipientType] = None
    recipient_user_id: Optional[UUID] = None
    recipient_role_id: Optional[UUID] = None
    is_active: Optional[bool] = None


class ReportConfigResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    tenant_id: UUID
    created_by_user_id: UUID
    name: str
    description: Optional[str] = None
    project_ids: List[str] = Field(default_factory=list)
    included_sections: List[str] = Field(default_factory=list)
    comparisons: List[str] = Field(default_factory=list)
    date_range_days: Optional[int] = None
    frequency: str
    schedule_day: Optional[int] = None
    schedule_time: str
    recipient_type: str
    recipient_user_id: Optional[UUID] = None
    recipient_role_id: Optional[UUID] = None
    recipient_label: Optional[str] = None
    is_active: bool
    last_generated_at: Optional[datetime] = None
    next_run_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime


class GeneratedReportSummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    tenant_id: UUID
    report_config_id: UUID
    report_name: str
    trigger_type: str
    generated_by_user_id: Optional[UUID] = None
    emailed_to: List[str] = Field(default_factory=list)
    generated_at: datetime
    included_sections: List[str] = Field(default_factory=list)
    comparisons: List[str] = Field(default_factory=list)


class GeneratedReportDetailResponse(GeneratedReportSummaryResponse):
    snapshot_data: Dict[str, Any] = Field(default_factory=dict)
