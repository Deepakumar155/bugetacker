"""
Phase 7: Attachment Repository
Handles database operations for attachment metadata.
"""
from typing import Optional, List, Tuple
from uuid import UUID
from sqlalchemy.orm import Session

from models.attachment import Attachment


class AttachmentRepository:

    @staticmethod
    def create(db: Session, attachment: Attachment) -> Attachment:
        try:
            db.add(attachment)
            db.commit()
            db.refresh(attachment)
            return attachment
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def get_by_id(
        db: Session, attachment_id: UUID, tenant_id: Optional[UUID] = None
    ) -> Optional[Attachment]:
        query = db.query(Attachment).filter(Attachment.id == attachment_id)
        if tenant_id:
            query = query.filter(Attachment.tenant_id == tenant_id)
        return query.first()

    @staticmethod
    def get_by_s3_key(db: Session, s3_key: str) -> Optional[Attachment]:
        return db.query(Attachment).filter(Attachment.s3_key == s3_key).first()

    @staticmethod
    def list_by_target(
        db: Session,
        tenant_id: UUID,
        issue_id: Optional[UUID] = None,
        test_execution_result_id: Optional[UUID] = None,
        limit: int = 50,
        offset: int = 0,
    ) -> Tuple[List[Attachment], int]:
        query = db.query(Attachment).filter(Attachment.tenant_id == tenant_id)
        if issue_id:
            query = query.filter(Attachment.issue_id == issue_id)
        if test_execution_result_id:
            query = query.filter(Attachment.test_execution_result_id == test_execution_result_id)

        total = query.count()
        items = query.order_by(Attachment.created_at.desc()).offset(offset).limit(limit).all()
        return items, total

    @staticmethod
    def delete(db: Session, attachment: Attachment) -> None:
        try:
            db.delete(attachment)
            db.commit()
        except Exception:
            db.rollback()
            raise
