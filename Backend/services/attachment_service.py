"""
Phase 7: Attachment Service
Business logic for attachment upload intent, presigned URLs,
tenant boundary validation, and secure downloads/deletion.
"""
import uuid
import re
from typing import Optional, List, Tuple
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import text

from core.config import settings
from core.s3 import (
    generate_presigned_upload_url,
    generate_presigned_download_url,
    delete_s3_object,
)
from models.user import User
from models.attachment import Attachment
from schemas.attachment import (
    AttachmentUploadIntent,
    AttachmentUploadUrlResponse,
    AttachmentResponse,
)
from repositories.attachment_repository import AttachmentRepository

# Allowed MIME types for attachments (documents, images, archives, data)
ALLOWED_MIME_TYPES = {
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
    "image/svg+xml",
    "application/pdf",
    "text/plain",
    "text/csv",
    "application/json",
    "application/xml",
    "text/xml",
    "application/zip",
    "application/x-zip-compressed",
    "application/gzip",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}


def _sanitize_filename(filename: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_.-]", "_", filename)
    return cleaned[:100] or "attachment"


class AttachmentService:

    @staticmethod
    def _validate_target(
        db: Session,
        tenant_id: UUID,
        issue_id: Optional[UUID] = None,
        test_execution_result_id: Optional[UUID] = None,
    ):
        if issue_id:
            row = db.execute(
                text("SELECT id FROM issues WHERE id = :i AND tenant_id = :t AND is_deleted = false"),
                {"i": str(issue_id), "t": str(tenant_id)},
            ).fetchone()
            if not row:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Issue {issue_id} not found in this tenant",
                )
        elif test_execution_result_id:
            row = db.execute(
                text("SELECT id FROM test_execution_results WHERE id = :r AND tenant_id = :t"),
                {"r": str(test_execution_result_id), "t": str(tenant_id)},
            ).fetchone()
            if not row:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Test execution result {test_execution_result_id} not found in this tenant",
                )
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Either issue_id or test_execution_result_id must be provided",
            )

    @staticmethod
    def request_upload_intent(
        db: Session,
        data: AttachmentUploadIntent,
        current_user: User,
        tenant_id: UUID,
    ) -> AttachmentUploadUrlResponse:
        # 1. Size check
        if data.file_size_bytes <= 0 or data.file_size_bytes > settings.MAX_ATTACHMENT_SIZE_BYTES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"File size must be between 1 and {settings.MAX_ATTACHMENT_SIZE_BYTES} bytes",
            )

        # 2. MIME type check
        if data.mime_type.lower() not in ALLOWED_MIME_TYPES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"MIME type '{data.mime_type}' is not permitted for attachments",
            )

        # 3. Validate target entity exists in tenant
        AttachmentService._validate_target(
            db, tenant_id, data.issue_id, data.test_execution_result_id
        )

        # 4. Generate S3 key
        clean_name = _sanitize_filename(data.file_name)
        att_id = uuid.uuid4()
        if data.issue_id:
            s3_key = f"tenants/{tenant_id}/issues/{data.issue_id}/{att_id}_{clean_name}"
        else:
            s3_key = f"tenants/{tenant_id}/executions/{data.test_execution_result_id}/{att_id}_{clean_name}"

        # 5. Generate Presigned PUT URL
        upload_url = generate_presigned_upload_url(
            object_key=s3_key,
            content_type=data.mime_type,
            expiration_sec=settings.S3_PRESIGNED_EXPIRATION_SEC,
        )

        # 6. Save metadata record
        attachment = Attachment(
            id=att_id,
            tenant_id=tenant_id,
            issue_id=data.issue_id,
            test_execution_result_id=data.test_execution_result_id,
            file_name=data.file_name,
            file_size_bytes=data.file_size_bytes,
            mime_type=data.mime_type,
            s3_bucket=settings.S3_BUCKET_NAME,
            s3_key=s3_key,
            sha256_hash=data.sha256_hash,
            uploaded_by_user_id=current_user.id,
        )
        AttachmentRepository.create(db, attachment)

        return AttachmentUploadUrlResponse(
            attachment_id=attachment.id,
            s3_key=s3_key,
            upload_url=upload_url,
            expires_in_sec=settings.S3_PRESIGNED_EXPIRATION_SEC,
        )

    @staticmethod
    def get_attachment(
        db: Session,
        attachment_id: UUID,
        tenant_id: UUID,
    ) -> AttachmentResponse:
        attachment = AttachmentRepository.get_by_id(db, attachment_id, tenant_id=tenant_id)
        if not attachment:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Attachment {attachment_id} not found",
            )

        # Generate presigned download URL
        download_url = generate_presigned_download_url(
            object_key=attachment.s3_key,
            bucket_name=attachment.s3_bucket,
            expiration_sec=settings.S3_PRESIGNED_EXPIRATION_SEC,
            response_content_disposition=f'attachment; filename="{attachment.file_name}"',
        )

        resp = AttachmentResponse.model_validate(attachment)
        resp.download_url = download_url
        return resp

    @staticmethod
    def list_attachments(
        db: Session,
        tenant_id: UUID,
        issue_id: Optional[UUID] = None,
        test_execution_result_id: Optional[UUID] = None,
        limit: int = 50,
        offset: int = 0,
    ) -> Tuple[List[AttachmentResponse], int]:
        items, total = AttachmentRepository.list_by_target(
            db=db,
            tenant_id=tenant_id,
            issue_id=issue_id,
            test_execution_result_id=test_execution_result_id,
            limit=limit,
            offset=offset,
        )
        response_items: List[AttachmentResponse] = []
        for att in items:
            download_url = generate_presigned_download_url(
                object_key=att.s3_key,
                bucket_name=att.s3_bucket,
                expiration_sec=settings.S3_PRESIGNED_EXPIRATION_SEC,
                response_content_disposition=f'attachment; filename="{att.file_name}"',
            )
            r = AttachmentResponse.model_validate(att)
            r.download_url = download_url
            response_items.append(r)

        return response_items, total

    @staticmethod
    def delete_attachment(
        db: Session,
        attachment_id: UUID,
        current_user: User,
        tenant_id: UUID,
    ) -> None:
        attachment = AttachmentRepository.get_by_id(db, attachment_id, tenant_id=tenant_id)
        if not attachment:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Attachment {attachment_id} not found",
            )

        # Authorization: Uploader or Tenant Admin
        is_uploader = attachment.uploaded_by_user_id == current_user.id
        is_admin = current_user.is_platform_admin or (
            current_user.role and current_user.role.permissions and
            current_user.role.permissions.get("admin") is True
        )
        if not (is_uploader or is_admin):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only the uploader or an administrator can delete this attachment",
            )

        # 1. Delete from S3
        delete_s3_object(attachment.s3_key, bucket_name=attachment.s3_bucket)

        # 2. Delete from DB
        AttachmentRepository.delete(db, attachment)
