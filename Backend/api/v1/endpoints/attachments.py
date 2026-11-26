"""
Phase 7: Attachment API Endpoints
"""
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import (
    get_current_user,
    get_current_tenant_id,
    require_any_permission,
)
from models.user import User
from schemas.attachment import (
    AttachmentUploadIntent,
    AttachmentUploadUrlResponse,
    AttachmentResponse,
    PaginatedAttachmentsResponse,
)
from services.attachment_service import AttachmentService

router = APIRouter()

ATTACHMENT_READ_PERMISSIONS = (
    "attachments:read",
    "issue:read",
    "issue:create",
    "issue:update",
    "issue:transition",
    "issue:comment",
    "issue:delete",
    "issue:manage",
    "test_case:read",
    "test_case:create",
    "test_case:update",
    "test_case:delete",
    "test_case:manage",
    "test_runs:read",
    "test_runs:create",
    "test_runs:update",
    "test_runs:execute",
    "test_runs:delete",
    "test:read",
    "test:write",
    "admin",
)


@router.post(
    "/attachments/upload-intent",
    response_model=AttachmentUploadUrlResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["Attachments"],
    summary="Request a secure presigned upload URL for an attachment",
)
def request_upload_intent(
    data: AttachmentUploadIntent,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(
        "attachments:create", "issue:create", "issue:update", "issue:manage",
        "issue:write", "test_case:create", "test_case:update", "test_runs:execute",
        "test:write", "admin"
    )),
    tenant_id: UUID = Depends(get_current_tenant_id),
):
    return AttachmentService.request_upload_intent(db, data, current_user, tenant_id)


@router.get(
    "/attachments/{attachment_id}",
    response_model=AttachmentResponse,
    tags=["Attachments"],
    summary="Get attachment metadata and a secure temporary download URL",
)
def get_attachment(
    attachment_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(*ATTACHMENT_READ_PERMISSIONS)),
    tenant_id: UUID = Depends(get_current_tenant_id),
):
    return AttachmentService.get_attachment(db, attachment_id, tenant_id, current_user=current_user)


@router.get(
    "/attachments",
    response_model=PaginatedAttachmentsResponse,
    tags=["Attachments"],
    summary="List attachments for an issue or test execution result",
)
def list_attachments(
    issue_id: Optional[UUID] = Query(None),
    test_execution_result_id: Optional[UUID] = Query(None),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(*ATTACHMENT_READ_PERMISSIONS)),
    tenant_id: UUID = Depends(get_current_tenant_id),
):
    items, total = AttachmentService.list_attachments(
        db=db,
        tenant_id=tenant_id,
        issue_id=issue_id,
        test_execution_result_id=test_execution_result_id,
        limit=limit,
        offset=offset,
        current_user=current_user,
    )
    return PaginatedAttachmentsResponse(total=total, limit=limit, offset=offset, items=items)


@router.delete(
    "/attachments/{attachment_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["Attachments"],
    summary="Delete an attachment and its S3 object",
)
def delete_attachment(
    attachment_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_any_permission(
        "attachments:delete", "issue:delete", "issue:manage", "issue:write",
        "test_case:delete", "test:write", "admin"
    )),
    tenant_id: UUID = Depends(get_current_tenant_id),
):
    AttachmentService.delete_attachment(db, attachment_id, current_user, tenant_id)
