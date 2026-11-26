from typing import Optional, List, Tuple, Dict, Any
from uuid import UUID
from sqlalchemy import text, or_
from sqlalchemy.orm import Session

from models.issue import Issue, IssueComment, IssueHistory
from models.user import User
from schemas.issue import IssueUpdate


class IssueRepository:
    @staticmethod
    def allocate_next_number_and_key(db: Session, tenant_id: UUID, project_id: UUID) -> Tuple[int, str]:
        """
        Atomically allocates the next monotonic issue number within the (tenant_id, project_id) namespace
        using an advisory lock on the transaction, and computes the immutable issue_key.
        """
        # Acquire advisory transaction lock for the tenant/project pair
        db.execute(
            text("SELECT pg_advisory_xact_lock(hashtext(:t), hashtext(:p))"),
            {"t": str(tenant_id), "p": str(project_id)}
        )

        # Get next issue number
        next_num = db.scalar(
            text("SELECT COALESCE(MAX(issue_number), 0) + 1 FROM issues WHERE tenant_id = :t AND project_id = :p"),
            {"t": tenant_id, "p": project_id}
        )

        # Fetch project slug for prefix
        proj_row = db.execute(
            text("SELECT slug FROM projects WHERE id = :p AND tenant_id = :t"),
            {"p": project_id, "t": tenant_id}
        ).fetchone()

        prefix = (proj_row[0].upper() if proj_row and proj_row[0] else "ISSUE")
        issue_key = f"{prefix}-{next_num}"

        return next_num, issue_key

    @staticmethod
    def create(db: Session, issue: Issue) -> Issue:
        try:
            db.add(issue)
            db.commit()
            db.refresh(issue)
            return issue
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def get_by_id(db: Session, issue_id: UUID, tenant_id: Optional[UUID] = None) -> Optional[Issue]:
        query = db.query(Issue).filter(Issue.id == issue_id)
        if tenant_id:
            query = query.filter(Issue.tenant_id == tenant_id)
        return query.first()

    @staticmethod
    def get_by_key(db: Session, issue_key: str, tenant_id: UUID) -> Optional[Issue]:
        return db.query(Issue).filter(Issue.tenant_id == tenant_id, Issue.issue_key == issue_key).first()

    @staticmethod
    def list_issues(
        db: Session,
        tenant_id: UUID,
        project_id: Optional[UUID] = None,
        issue_category: Optional[str] = None,
        issue_type_id: Optional[UUID] = None,
        priority_id: Optional[UUID] = None,
        severity_id: Optional[UUID] = None,
        current_state_id: Optional[UUID] = None,
        assignee_id: Optional[UUID] = None,
        reporter_id: Optional[UUID] = None,
        search: Optional[str] = None,
        include_deleted: bool = False,
        limit: int = 50,
        offset: int = 0,
        current_user: Optional[User] = None,
    ) -> Tuple[List[Issue], int]:
        from core.access_scope import apply_issue_visibility_filter

        query = db.query(Issue).filter(Issue.tenant_id == tenant_id)
        if current_user is not None:
            query = apply_issue_visibility_filter(query, db, current_user, tenant_id)

        if not include_deleted:
            query = query.filter(Issue.is_deleted.is_(False))

        if project_id:
            query = query.filter(Issue.project_id == project_id)
        if issue_category:
            query = query.filter(Issue.issue_category == issue_category)
        if issue_type_id:
            query = query.filter(Issue.issue_type_id == issue_type_id)
        if priority_id:
            query = query.filter(Issue.priority_id == priority_id)
        if severity_id:
            query = query.filter(Issue.severity_id == severity_id)
        if current_state_id:
            query = query.filter(Issue.current_state_id == current_state_id)
        if assignee_id:
            query = query.filter(Issue.assignee_id == assignee_id)
        if reporter_id:
            query = query.filter(Issue.reporter_id == reporter_id)
        if search:
            search_pattern = f"%{search}%"
            query = query.filter(
                or_(
                    Issue.title.ilike(search_pattern),
                    Issue.description.ilike(search_pattern),
                    Issue.issue_key.ilike(search_pattern)
                )
            )

        total = query.count()
        items = query.order_by(Issue.created_at.desc()).offset(offset).limit(limit).all()
        return items, total

    @staticmethod
    def update(db: Session, issue: Issue, update_dict: Dict[str, Any]) -> Issue:
        try:
            for k, v in update_dict.items():
                if hasattr(issue, k):
                    setattr(issue, k, v)
            db.commit()
            db.refresh(issue)
            return issue
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def soft_delete(db: Session, issue: Issue) -> None:
        try:
            issue.is_deleted = True
            db.commit()
            db.refresh(issue)
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def hard_delete(db: Session, issue: Issue) -> None:
        db.delete(issue)
        db.commit()


class IssueCommentRepository:
    @staticmethod
    def create(db: Session, comment: IssueComment) -> IssueComment:
        db.add(comment)
        db.commit()
        db.refresh(comment)
        return comment

    @staticmethod
    def get_by_id(db: Session, comment_id: UUID, tenant_id: Optional[UUID] = None) -> Optional[IssueComment]:
        query = db.query(IssueComment).filter(IssueComment.id == comment_id)
        if tenant_id:
            query = query.filter(IssueComment.tenant_id == tenant_id)
        return query.first()

    @staticmethod
    def list_by_issue(
        db: Session,
        issue_id: UUID,
        tenant_id: UUID,
        include_internal: bool = True,
        limit: int = 50,
        offset: int = 0
    ) -> List[IssueComment]:
        query = db.query(IssueComment).filter(
            IssueComment.issue_id == issue_id,
            IssueComment.tenant_id == tenant_id,
            IssueComment.is_deleted.is_(False)
        )
        if not include_internal:
            query = query.filter(IssueComment.is_internal.is_(False))

        return query.order_by(IssueComment.created_at.asc()).offset(offset).limit(limit).all()

    @staticmethod
    def update(db: Session, comment: IssueComment, body: str) -> IssueComment:
        comment.comment_body = body
        comment.is_edited = True
        db.commit()
        db.refresh(comment)
        return comment

    @staticmethod
    def soft_delete(db: Session, comment: IssueComment) -> None:
        comment.is_deleted = True
        db.commit()
        db.refresh(comment)


class IssueHistoryRepository:
    @staticmethod
    def record_change(
        db: Session,
        tenant_id: UUID,
        issue_id: UUID,
        changed_by_user_id: UUID,
        field_name: str,
        old_value: Optional[str],
        new_value: Optional[str]
    ) -> IssueHistory:
        history = IssueHistory(
            tenant_id=tenant_id,
            issue_id=issue_id,
            changed_by_user_id=changed_by_user_id,
            field_name=field_name,
            old_value=str(old_value) if old_value is not None else None,
            new_value=str(new_value) if new_value is not None else None,
        )
        db.add(history)
        db.commit()
        db.refresh(history)
        return history

    @staticmethod
    def list_by_issue(db: Session, issue_id: UUID, tenant_id: UUID) -> List[IssueHistory]:
        return db.query(IssueHistory).filter(
            IssueHistory.issue_id == issue_id,
            IssueHistory.tenant_id == tenant_id
        ).order_by(IssueHistory.created_at.desc()).all()
