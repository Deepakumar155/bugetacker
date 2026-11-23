"""
Phase 7: Attachment Schemas
"""
from typing import Optional, List
from uuid import UUID
from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, model_validator


class AttachmentUploadIntent(BaseModel):
    __test__ = False
    file_name: str = Field(..., min_length=1, max_length=255)
    file_size_bytes: int = Field(..., gt=0, le=26214400, description="Max 25 MB")
    mime_type: str = Field(..., min_length=3, max_length=100)
    sha256_hash: str = Field(..., min_length=64, max_length=64)
    issue_id: Optional[UUID] = None
    test_execution_result_id: Optional[UUID] = None

    @model_validator(mode="after")
    def validate_exclusive_target(self):
        targets = [self.issue_id, self.test_execution_result_id]
        non_null_count = sum(1 for t in targets if t is not None)
        if non_null_count != 1:
            raise ValueError("Exactly one of issue_id or test_execution_result_id must be provided")
        return self


class AttachmentUploadUrlResponse(BaseModel):
    __test__ = False
    attachment_id: UUID
    s3_key: str
    upload_url: str
    expires_in_sec: int


class AttachmentResponse(BaseModel):
    __test__ = False
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    tenant_id: UUID
    issue_id: Optional[UUID] = None
    test_execution_result_id: Optional[UUID] = None
    file_name: str
    file_size_bytes: int
    mime_type: str
    s3_bucket: str
    s3_key: str
    sha256_hash: str
    uploaded_by_user_id: UUID
    created_at: datetime
    download_url: Optional[str] = None


class PaginatedAttachmentsResponse(BaseModel):
    __test__ = False
    total: int
    limit: int
    offset: int
    items: List[AttachmentResponse]
