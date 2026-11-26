import uuid
from datetime import date
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import (
    get_current_user,
    get_current_tenant_id,
    require_active_role,
    require_any_permission,
)
from models.user import User
from schemas.time_log import (
    TimesheetGenerateRequest,
    TimesheetSubmitRequest,
    TimesheetRejectRequest,
    TimesheetResponse,
)
from services.timesheet_service import TimesheetService

router = APIRouter()

TIMESHEET_READ_PERMISSIONS = (
    "admin",
    "timesheet:read",
    "timesheet:write",
    "timesheet:approve",
    "timesheet:manage",
)
TIMESHEET_WRITE_PERMISSIONS = (
    "admin",
    "timesheet:write",
    "timesheet:manage",
)
TIMESHEET_APPROVE_PERMISSIONS = (
    "admin",
    "timesheet:approve",
    "timesheet:manage",
)


@router.post(
    "/generate",
    response_model=TimesheetResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Generate or recalculate a periodic timesheet for a user"
)
def generate_timesheet(
    data: TimesheetGenerateRequest,
    tenant_id: uuid.UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*TIMESHEET_WRITE_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    return TimesheetService.generate_timesheet(tenant_id, current_user, data, db)


@router.get(
    "",
    response_model=List[TimesheetResponse],
    summary="List timesheets with optional status and period filters"
)
def list_timesheets(
    user_id: Optional[uuid.UUID] = Query(None, description="Filter by user"),
    status: Optional[str] = Query(None, description="Filter by status (DRAFT, SUBMITTED, APPROVED, REJECTED)"),
    period_start: Optional[date] = Query(None, description="Filter from period start"),
    period_end: Optional[date] = Query(None, description="Filter up to period end"),
    limit: int = Query(100, ge=1, le=200),
    offset: int = Query(0, ge=0),
    tenant_id: uuid.UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*TIMESHEET_READ_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    return TimesheetService.list_timesheets(
        tenant_id=tenant_id,
        db=db,
        current_user=current_user,
        user_id=user_id,
        status_filter=status,
        period_start=period_start,
        period_end=period_end,
        limit=limit,
        offset=offset
    )


@router.get(
    "/approvals/pending",
    response_model=List[TimesheetResponse],
    summary="List timesheets waiting for current user's approval"
)
@router.get(
    "/pending-approvals",
    response_model=List[TimesheetResponse],
    summary="List timesheets waiting for current user's approval (alias)"
)
def list_pending_approvals(
    tenant_id: uuid.UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_active_role),
    db: Session = Depends(get_db),
):
    if not TimesheetService._is_timesheet_approver(current_user, tenant_id, db):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Permission denied: You need 'Approve & Reject Timesheets' permission or an assigned timesheet approval rule to view pending approvals.",
        )
    return TimesheetService.list_pending_approvals(tenant_id, current_user, db)


@router.get(
    "/{timesheet_id}",
    response_model=TimesheetResponse,
    summary="Get timesheet details including linked time logs"
)
def get_timesheet_detail(
    timesheet_id: uuid.UUID,
    tenant_id: uuid.UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*TIMESHEET_READ_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    return TimesheetService.get_timesheet_detail(timesheet_id, tenant_id, current_user, db)


@router.post(
    "/{timesheet_id}/submit",
    response_model=TimesheetResponse,
    summary="Submit a timesheet for approval"
)
def submit_timesheet(
    timesheet_id: uuid.UUID,
    data: Optional[TimesheetSubmitRequest] = None,
    tenant_id: uuid.UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*TIMESHEET_WRITE_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    notes = data.notes if data else None
    return TimesheetService.submit_timesheet(timesheet_id, tenant_id, current_user, notes, db)


@router.post(
    "/{timesheet_id}/approve",
    response_model=TimesheetResponse,
    summary="Approve a submitted timesheet"
)
def approve_timesheet(
    timesheet_id: uuid.UUID,
    tenant_id: uuid.UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_active_role),
    db: Session = Depends(get_db),
):
    return TimesheetService.approve_timesheet(timesheet_id, tenant_id, current_user, db)


@router.post(
    "/{timesheet_id}/reject",
    response_model=TimesheetResponse,
    summary="Reject a submitted timesheet with feedback reason"
)
def reject_timesheet(
    timesheet_id: uuid.UUID,
    data: TimesheetRejectRequest,
    tenant_id: uuid.UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_active_role),
    db: Session = Depends(get_db),
):
    return TimesheetService.reject_timesheet(timesheet_id, tenant_id, current_user, data.reason, db)
