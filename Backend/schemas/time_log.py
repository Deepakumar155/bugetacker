import uuid
from decimal import Decimal
from datetime import date, datetime
from typing import Optional, List, Dict
from pydantic import BaseModel, Field


class TimeLogCreate(BaseModel):
    issue_id: uuid.UUID
    spent_date: Optional[date] = None
    hours: Decimal = Field(..., gt=0, le=24, description="Hours worked, e.g. 1.5")
    activity_type: str = Field(default="Bug Fixing", max_length=50)
    description: Optional[str] = None


class TimeLogUpdate(BaseModel):
    spent_date: Optional[date] = None
    hours: Optional[Decimal] = Field(None, gt=0, le=24)
    activity_type: Optional[str] = Field(None, max_length=50)
    description: Optional[str] = None


class TimeLogResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    project_id: uuid.UUID
    project_name: Optional[str] = None
    issue_id: uuid.UUID
    issue_key: Optional[str] = None
    issue_title: Optional[str] = None
    issue_category: Optional[str] = None
    user_id: uuid.UUID
    user_name: Optional[str] = None
    user_email: Optional[str] = None
    timesheet_id: Optional[uuid.UUID] = None
    timesheet_status: Optional[str] = None
    spent_date: date
    hours: Decimal
    activity_type: str
    description: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class TimesheetSummaryItem(BaseModel):
    name: str
    id: Optional[str] = None
    hours: float


class TimesheetDayItem(BaseModel):
    date: str
    hours: float


class TimesheetSummaryResponse(BaseModel):
    total_hours: float
    total_entries: int
    by_user: List[TimesheetSummaryItem]
    by_project: List[TimesheetSummaryItem]
    by_activity: List[TimesheetSummaryItem]
    by_day: List[TimesheetDayItem]


class TimesheetGenerateRequest(BaseModel):
    user_id: Optional[uuid.UUID] = None
    period_start: date
    period_end: date
    notes: Optional[str] = None
    auto_submit: bool = False


class TimesheetSubmitRequest(BaseModel):
    notes: Optional[str] = None


class TimesheetRejectRequest(BaseModel):
    reason: str = Field(min_length=2, max_length=1000, description="Reason for rejecting the timesheet")


class TimesheetResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    user_id: uuid.UUID
    user_name: Optional[str] = None
    user_email: Optional[str] = None
    period_start: date
    period_end: date
    total_hours: Decimal
    status: str
    submitted_at: Optional[datetime] = None
    approved_at: Optional[datetime] = None
    approved_by_id: Optional[uuid.UUID] = None
    approved_by_name: Optional[str] = None
    approver_role_id: Optional[uuid.UUID] = None
    approver_role_name: Optional[str] = None
    rejection_reason: Optional[str] = None
    notes: Optional[str] = None
    entries_count: int = 0
    time_logs: Optional[List[TimeLogResponse]] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
