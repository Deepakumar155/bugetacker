"""
Phase 7: Attachment Service
Business logic for attachment upload intent, presigned URLs,
tenant boundary validation, and secure downloads/deletion.
"""
import hashlib
import mimetypes
import uuid
import re
from pathlib import Path
from typing import Optional, List, Tuple
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import text

from core.config import settings
from core.local_storage import (
    save_local_file,
    get_local_file_path,
    delete_local_file,
)
from core.s3 import (
    upload_s3_bytes,
    generate_presigned_upload_url,
    generate_presigned_download_url,
    delete_s3_object,
)
from core.access_scope import (
    can_access_issue,
    ensure_issue_access,
    ensure_project_access,
    get_accessible_project_ids,
    is_workspace_admin,
)
from models.issue import Issue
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


def _build_storage_key(
    tenant_id: UUID,
    att_id: UUID,
    clean_name: str,
    issue_id: Optional[UUID] = None,
    test_execution_result_id: Optional[UUID] = None,
) -> str:
    if issue_id:
        return f"tenants/{tenant_id}/issues/{issue_id}/{att_id}_{clean_name}"
    return f"tenants/{tenant_id}/executions/{test_execution_result_id}/{att_id}_{clean_name}"


def _build_download_url(attachment: Attachment) -> str:
    if attachment.s3_bucket == "local":
        return f"/api/v1/attachments/{attachment.id}/file"
    return generate_presigned_download_url(
        object_key=attachment.s3_key,
        bucket_name=attachment.s3_bucket,
        expiration_sec=settings.S3_PRESIGNED_EXPIRATION_SEC,
        response_content_disposition=f'attachment; filename="{attachment.file_name}"',
    )


class AttachmentService:

    @staticmethod
    def _validate_target(
        db: Session,
        tenant_id: UUID,
        issue_id: Optional[UUID] = None,
        test_execution_result_id: Optional[UUID] = None,
        current_user: Optional[User] = None,
    ):
        if issue_id:
            issue = (
                db.query(Issue)
                .filter(Issue.id == issue_id, Issue.tenant_id == tenant_id, Issue.is_deleted == False)
                .first()
            )
            if not issue:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Issue {issue_id} not found in this tenant",
                )
            if current_user is not None:
                ensure_issue_access(db, current_user, tenant_id, issue)
        elif test_execution_result_id:
            row = db.execute(
                text("SELECT id, project_id FROM test_execution_results WHERE id = :r AND tenant_id = :t"),
                {"r": str(test_execution_result_id), "t": str(tenant_id)},
            ).fetchone()
            if not row:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Test execution result {test_execution_result_id} not found in this tenant",
                )
            if current_user is not None:
                ensure_project_access(db, current_user, tenant_id, row[1])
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

        # 3. Validate target entity exists in tenant & user has record-level access
        AttachmentService._validate_target(
            db, tenant_id, data.issue_id, data.test_execution_result_id, current_user=current_user
        )

        # 4. Generate storage key
        clean_name = _sanitize_filename(data.file_name)
        att_id = uuid.uuid4()
        s3_key = _build_storage_key(
            tenant_id, att_id, clean_name, data.issue_id, data.test_execution_result_id
        )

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
    def upload_file(
        db: Session,
        file_name: str,
        content: bytes,
        content_type: Optional[str],
        current_user: User,
        tenant_id: UUID,
        issue_id: Optional[UUID] = None,
        test_execution_result_id: Optional[UUID] = None,
    ) -> AttachmentResponse:
        file_size = len(content)
        if file_size <= 0 or file_size > settings.MAX_ATTACHMENT_SIZE_BYTES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"File size must be between 1 and {settings.MAX_ATTACHMENT_SIZE_BYTES} bytes",
            )

        mime_type = (content_type or "").split(";")[0].strip().lower()
        if not mime_type or mime_type == "application/octet-stream":
            guessed, _ = mimetypes.guess_type(file_name)
            if guessed:
                mime_type = guessed.lower()
        if mime_type not in ALLOWED_MIME_TYPES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"MIME type '{mime_type or 'unknown'}' is not permitted for attachments",
            )

        AttachmentService._validate_target(
            db, tenant_id, issue_id, test_execution_result_id, current_user=current_user
        )

        clean_name = _sanitize_filename(file_name)
        att_id = uuid.uuid4()
        storage_key = _build_storage_key(
            tenant_id, att_id, clean_name, issue_id, test_execution_result_id
        )
        sha256_hash = hashlib.sha256(content).hexdigest()

        if settings.ATTACHMENT_STORAGE_BACKEND.lower() == "local":
            save_local_file(storage_key, content)
            bucket = "local"
        else:
            try:
                upload_s3_bytes(
                    object_key=storage_key,
                    data=content,
                    content_type=mime_type,
                    bucket_name=settings.S3_BUCKET_NAME,
                )
            except Exception as exc:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"S3 upload failed: {exc}",
                )
            bucket = settings.S3_BUCKET_NAME

        attachment = Attachment(
            id=att_id,
            tenant_id=tenant_id,
            issue_id=issue_id,
            test_execution_result_id=test_execution_result_id,
            file_name=file_name[:255],
            file_size_bytes=file_size,
            mime_type=mime_type,
            s3_bucket=bucket,
            s3_key=storage_key,
            sha256_hash=sha256_hash,
            uploaded_by_user_id=current_user.id,
        )
        AttachmentRepository.create(db, attachment)

        resp = AttachmentResponse.model_validate(attachment)
        resp.download_url = _build_download_url(attachment)
        return resp

    @staticmethod
    def get_attachment_file(
        db: Session,
        attachment_id: UUID,
        tenant_id: UUID,
        current_user: Optional[User] = None,
    ) -> Tuple[Attachment, Optional[Path], Optional[str]]:
        attachment = AttachmentRepository.get_by_id(db, attachment_id, tenant_id=tenant_id)
        if not attachment:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Attachment {attachment_id} not found",
            )

        if current_user is not None:
            AttachmentService._validate_target(
                db,
                tenant_id,
                issue_id=attachment.issue_id,
                test_execution_result_id=attachment.test_execution_result_id,
                current_user=current_user,
            )

        if attachment.s3_bucket == "local":
            return attachment, get_local_file_path(attachment.s3_key), None

        presigned = generate_presigned_download_url(
            object_key=attachment.s3_key,
            bucket_name=attachment.s3_bucket,
            expiration_sec=settings.S3_PRESIGNED_EXPIRATION_SEC,
            response_content_disposition=f'attachment; filename="{attachment.file_name}"',
        )
        return attachment, None, presigned

    @staticmethod
    def get_attachment(
        db: Session,
        attachment_id: UUID,
        tenant_id: UUID,
        current_user: Optional[User] = None,
    ) -> AttachmentResponse:
        attachment = AttachmentRepository.get_by_id(db, attachment_id, tenant_id=tenant_id)
        if not attachment:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Attachment {attachment_id} not found",
            )

        if current_user is not None:
            AttachmentService._validate_target(
                db,
                tenant_id,
                issue_id=attachment.issue_id,
                test_execution_result_id=attachment.test_execution_result_id,
                current_user=current_user,
            )

        resp = AttachmentResponse.model_validate(attachment)
        resp.download_url = _build_download_url(attachment)
        return resp

    @staticmethod
    def list_attachments(
        db: Session,
        tenant_id: UUID,
        issue_id: Optional[UUID] = None,
        test_execution_result_id: Optional[UUID] = None,
        limit: int = 50,
        offset: int = 0,
        current_user: Optional[User] = None,
    ) -> Tuple[List[AttachmentResponse], int]:
        if current_user is not None and (issue_id is not None or test_execution_result_id is not None):
            AttachmentService._validate_target(
                db,
                tenant_id,
                issue_id=issue_id,
                test_execution_result_id=test_execution_result_id,
                current_user=current_user,
            )
            items, total = AttachmentRepository.list_by_target(
                db=db,
                tenant_id=tenant_id,
                issue_id=issue_id,
                test_execution_result_id=test_execution_result_id,
                limit=limit,
                offset=offset,
            )
        elif current_user is not None and not is_workspace_admin(current_user):
            all_items, _ = AttachmentRepository.list_by_target(
                db=db,
                tenant_id=tenant_id,
                limit=1000,
                offset=0,
            )
            allowed_projects = get_accessible_project_ids(db, current_user, tenant_id)
            accessible_items = []
            for att in all_items:
                if att.issue_id:
                    iss = (
                        db.query(Issue)
                        .filter(Issue.id == att.issue_id, Issue.tenant_id == tenant_id, Issue.is_deleted == False)
                        .first()
                    )
                    if iss and can_access_issue(db, current_user, tenant_id, iss):
                        accessible_items.append(att)
                elif att.test_execution_result_id and allowed_projects:
                    row = db.execute(
                        text("SELECT project_id FROM test_execution_results WHERE id = :r AND tenant_id = :t"),
                        {"r": str(att.test_execution_result_id), "t": str(tenant_id)},
                    ).fetchone()
                    if row and row[0] in allowed_projects:
                        accessible_items.append(att)
            total = len(accessible_items)
            items = accessible_items[offset:offset + limit]
        else:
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
            r = AttachmentResponse.model_validate(att)
            r.download_url = _build_download_url(att)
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
        is_admin = is_workspace_admin(current_user)
        if not (is_uploader or is_admin):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only the uploader or an administrator can delete this attachment",
            )

        # 1. Delete from storage (local or S3)
        if attachment.s3_bucket == "local":
            delete_local_file(attachment.s3_key)
        else:
            delete_s3_object(attachment.s3_key, bucket_name=attachment.s3_bucket)

        # 2. Delete from DB
        AttachmentRepository.delete(db, attachment)
