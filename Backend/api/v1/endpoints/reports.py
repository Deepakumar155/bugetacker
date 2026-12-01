"""
Configurable Scheduled Reports & PDF Export API Endpoints.
"""
from typing import List
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import get_current_tenant_id, require_any_permission
from models.user import User
from schemas.report import (
    GeneratedReportDetailResponse,
    GeneratedReportSummaryResponse,
    ReportConfigCreate,
    ReportConfigResponse,
    ReportConfigUpdate,
)
from services.report_service import ReportService

router = APIRouter()

REPORT_VIEW_PERMISSIONS = ("admin", "analytics:read")
REPORT_MANAGE_PERMISSIONS = ("admin", "analytics:read", "workflow:manage")


@router.get("/configs", response_model=List[ReportConfigResponse], summary="List configurable report templates")
def list_report_configs(
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*REPORT_VIEW_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    return ReportService.list_configs(db, tenant_id)


@router.post(
    "/configs",
    response_model=ReportConfigResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a configurable report template",
)
def create_report_config(
    payload: ReportConfigCreate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*REPORT_MANAGE_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    return ReportService.create_config(db, tenant_id, current_user, payload.model_dump())


@router.put("/configs/{config_id}", response_model=ReportConfigResponse, summary="Update a report template")
def update_report_config(
    config_id: UUID,
    payload: ReportConfigUpdate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*REPORT_MANAGE_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    return ReportService.update_config(db, tenant_id, config_id, payload.model_dump(exclude_unset=True))


@router.delete(
    "/configs/{config_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a report template",
)
def delete_report_config(
    config_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*REPORT_MANAGE_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    ReportService.delete_config(db, tenant_id, config_id)


@router.post(
    "/configs/{config_id}/generate",
    response_model=GeneratedReportDetailResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Generate a report snapshot immediately",
)
def generate_report_now(
    config_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*REPORT_VIEW_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    return ReportService.generate_report(db, tenant_id, config_id, current_user=current_user, trigger_type="MANUAL")


@router.get("/generated", response_model=List[GeneratedReportSummaryResponse], summary="List generated report snapshots")
def list_generated_reports(
    limit: int = Query(50, ge=1, le=200),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*REPORT_VIEW_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    return ReportService.list_generated_reports(db, tenant_id, limit=limit)


@router.get("/generated/{generated_id}", response_model=GeneratedReportDetailResponse, summary="Get generated report snapshot")
def get_generated_report(
    generated_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*REPORT_VIEW_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    return ReportService.get_generated_report(db, tenant_id, generated_id)


@router.get("/generated/{generated_id}/export", summary="Export generated report as PDF")
def export_generated_report_pdf(
    generated_id: UUID,
    format: str = Query("pdf", pattern="^pdf$"),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*REPORT_VIEW_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    pdf_bytes, filename = ReportService.export_generated_pdf(db, tenant_id, generated_id)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.delete(
    "/generated/{generated_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a generated report snapshot",
)
def delete_generated_report(
    generated_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*REPORT_MANAGE_PERMISSIONS)),
    db: Session = Depends(get_db),
):
    ReportService.delete_generated_report(db, tenant_id, generated_id)
