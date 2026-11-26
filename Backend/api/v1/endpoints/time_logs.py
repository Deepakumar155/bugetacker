import uuid
from datetime import date
from typing import Optional, List
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import get_current_user, get_current_tenant_id, require_any_permission
from models.user import User
from schemas.time_log import (
    TimeLogCreate,
    TimeLogUpdate,
    TimeLogResponse,
    TimesheetSummaryResponse,
)
from services.time_log_service import TimeLogService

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


@router.post(
    "",
    response_model=TimeLogResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Log work time on an issue or bug"
)
def create_time_log(
    data: TimeLogCreate,
    tenant_id: uuid.UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*TIMESHEET_WRITE_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    return TimeLogService.create_time_log(tenant_id, current_user.id, data, db, current_user=current_user)


@router.get(
    "",
    response_model=List[TimeLogResponse],
    summary="List time logs with optional filters"
)
def list_time_logs(
    issue_id: Optional[uuid.UUID] = Query(None, description="Filter by Issue ID"),
    project_id: Optional[uuid.UUID] = Query(None, description="Filter by Project ID"),
    user_id: Optional[uuid.UUID] = Query(None, description="Filter by User ID"),
    start_date: Optional[date] = Query(None, description="Filter from spent date"),
    end_date: Optional[date] = Query(None, description="Filter up to spent date"),
    limit: int = Query(200, ge=1, le=500),
    offset: int = Query(0, ge=0),
    tenant_id: uuid.UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*TIMESHEET_READ_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    return TimeLogService.list_time_logs(
        tenant_id=tenant_id,
        db=db,
        issue_id=issue_id,
        project_id=project_id,
        user_id=user_id,
        start_date=start_date,
        end_date=end_date,
        limit=limit,
        offset=offset,
        current_user=current_user,
    )


@router.get(
    "/summary",
    response_model=TimesheetSummaryResponse,
    summary="Aggregated timesheet summary (hours by user, project, activity, and day)"
)
def get_timesheet_summary(
    start_date: Optional[date] = Query(None, description="Filter from spent date"),
    end_date: Optional[date] = Query(None, description="Filter up to spent date"),
    project_id: Optional[uuid.UUID] = Query(None, description="Filter by Project ID"),
    user_id: Optional[uuid.UUID] = Query(None, description="Filter by User ID"),
    tenant_id: uuid.UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*TIMESHEET_READ_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    return TimeLogService.get_timesheet_summary(
        tenant_id=tenant_id,
        db=db,
        start_date=start_date,
        end_date=end_date,
        project_id=project_id,
        user_id=user_id,
        current_user=current_user,
    )


@router.put(
    "/{time_log_id}",
    response_model=TimeLogResponse,
    summary="Update a time log entry"
)
def update_time_log(
    time_log_id: uuid.UUID,
    data: TimeLogUpdate,
    tenant_id: uuid.UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*TIMESHEET_WRITE_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    return TimeLogService.update_time_log(time_log_id, tenant_id, current_user, data, db)


@router.delete(
    "/{time_log_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a time log entry"
)
def delete_time_log(
    time_log_id: uuid.UUID,
    tenant_id: uuid.UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*TIMESHEET_WRITE_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    TimeLogService.delete_time_log(time_log_id, tenant_id, current_user, db)
