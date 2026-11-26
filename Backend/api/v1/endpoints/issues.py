from typing import Optional, List
from uuid import UUID
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import (
    get_current_user,
    get_current_tenant_id,
    require_permission,
    require_any_permission,
)
from models.user import User
from schemas.issue import (
    IssueCategory,
    IssueCreate,
    IssueUpdate,
    IssueTransitionRequest,
    IssueApprovalRequestCreate,
    IssueValidTransitionResponse,
    IssueResponse,
    IssueDetailResponse,
    PaginatedIssuesResponse,
    IssueCommentCreate,
    IssueCommentUpdate,
    IssueCommentResponse,
    IssueHistoryResponse,
)
from schemas.workflow import WorkflowApprovalListItem
from services.issue_service import (
    IssueService,
    IssueCommentService,
    IssueHistoryService,
)
from services.workflow_service import WorkflowApprovalService
from services.time_log_service import TimeLogService
from schemas.time_log import TimeLogResponse

router = APIRouter()


# ==========================================
# Issues Endpoints
# ==========================================

@router.post(
    "",
    response_model=IssueResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create issue or bug"
)
def create_issue(
    data: IssueCreate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "issue:create", "issue:manage")),
    db: Session = Depends(get_db),
):
    return IssueService.create_issue(
        db=db,
        data=data,
        current_user=current_user,
        tenant_id=tenant_id,
    )


@router.get(
    "",
    response_model=PaginatedIssuesResponse,
    summary="List issues with filtering, search and pagination"
)
def list_issues(
    project_id: Optional[UUID] = Query(None, description="Filter by project ID"),
    issue_category: Optional[IssueCategory] = Query(None, description="Filter by ISSUE or BUG"),
    issue_type_id: Optional[UUID] = Query(None, description="Filter by issue type ID"),
    priority_id: Optional[UUID] = Query(None, description="Filter by priority ID"),
    severity_id: Optional[UUID] = Query(None, description="Filter by severity ID"),
    current_state_id: Optional[UUID] = Query(None, description="Filter by workflow state ID"),
    assignee_id: Optional[UUID] = Query(None, description="Filter by assignee user ID"),
    reporter_id: Optional[UUID] = Query(None, description="Filter by reporter user ID"),
    search: Optional[str] = Query(None, description="Search text in title, description, or key"),
    include_deleted: bool = Query(False, description="Include soft-deleted issues"),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(
        require_any_permission(
            "admin",
            "issue:read",
            "issue:create",
            "issue:update",
            "issue:delete",
            "issue:transition",
            "issue:comment",
            "issue:manage",
            "timesheet:write",
            "timesheet:manage",
        )
    ),
    db: Session = Depends(get_db),
):
    items, total = IssueService.list_issues(
        db=db,
        tenant_id=tenant_id,
        project_id=project_id,
        issue_category=issue_category.value if issue_category else None,
        issue_type_id=issue_type_id,
        priority_id=priority_id,
        severity_id=severity_id,
        current_state_id=current_state_id,
        assignee_id=assignee_id,
        reporter_id=reporter_id,
        search=search,
        include_deleted=include_deleted,
        limit=limit,
        offset=offset,
        current_user=current_user,
    )
    return PaginatedIssuesResponse(
        items=items,
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/{issue_id}",
    response_model=IssueDetailResponse,
    summary="Get issue details with comments and history"
)
def get_issue(
    issue_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(
        require_any_permission(
            "admin",
            "issue:read",
            "issue:create",
            "issue:update",
            "issue:delete",
            "issue:transition",
            "issue:comment",
            "issue:manage",
        )
    ),
    db: Session = Depends(get_db),
):
    issue = IssueService.get_issue_by_id(db=db, issue_id=issue_id, tenant_id=tenant_id, current_user=current_user)
    return issue


@router.put(
    "/{issue_id}",
    response_model=IssueResponse,
    summary="Update issue fields"
)
def update_issue(
    issue_id: UUID,
    data: IssueUpdate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "issue:update", "issue:manage")),
    db: Session = Depends(get_db),
):
    return IssueService.update_issue(
        db=db,
        issue_id=issue_id,
        data=data,
        current_user=current_user,
        tenant_id=tenant_id,
    )


@router.post(
    "/{issue_id}/transitions",
    response_model=IssueResponse,
    summary="Execute state transition on issue"
)
def transition_issue(
    issue_id: UUID,
    data: IssueTransitionRequest,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "issue:transition", "issue:manage")),
    db: Session = Depends(get_db),
):
    return IssueService.transition_issue(
        db=db,
        issue_id=issue_id,
        data=data,
        current_user=current_user,
        tenant_id=tenant_id,
    )


@router.get(
    "/{issue_id}/transitions/valid",
    response_model=List[IssueValidTransitionResponse],
    summary="Get valid workflow transitions for an issue enriched with approval config",
)
def get_issue_valid_transitions(
    issue_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(
        require_any_permission(
            "admin",
            "issue:read",
            "issue:create",
            "issue:update",
            "issue:transition",
            "issue:comment",
            "issue:delete",
            "issue:manage",
        )
    ),
    db: Session = Depends(get_db),
):
    return IssueService.get_valid_transitions_for_issue(
        db=db,
        issue_id=issue_id,
        tenant_id=tenant_id,
        current_user=current_user,
    )


@router.post(
    "/{issue_id}/request-approval",
    response_model=List[WorkflowApprovalListItem],
    status_code=status.HTTP_201_CREATED,
    summary="Submit multi-step approval request for an approval-gated transition",
)
def request_issue_transition_approval(
    issue_id: UUID,
    data: IssueApprovalRequestCreate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "issue:transition", "issue:manage")),
    db: Session = Depends(get_db),
):
    return IssueService.request_transition_approval(
        db=db,
        issue_id=issue_id,
        data=data,
        current_user=current_user,
        tenant_id=tenant_id,
    )


@router.get(
    "/{issue_id}/approvals",
    response_model=List[WorkflowApprovalListItem],
    summary="List approval requests for an issue",
)
def list_issue_approvals(
    issue_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(
        require_any_permission(
            "admin",
            "issue:read",
            "issue:create",
            "issue:update",
            "issue:transition",
            "issue:comment",
            "issue:delete",
            "issue:manage",
            "approval:read",
            "approval:manage",
        )
    ),
    db: Session = Depends(get_db),
):
    IssueService.get_issue_by_id(db=db, issue_id=issue_id, tenant_id=tenant_id, current_user=current_user)
    return WorkflowApprovalService.list_approvals(
        db=db,
        tenant_id=tenant_id,
        current_user=current_user,
        status_filter="ALL",
        issue_id=issue_id,
    )


@router.delete(
    "/{issue_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Soft delete issue"
)
def delete_issue(
    issue_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "issue:delete", "issue:manage")),
    db: Session = Depends(get_db),
):
    IssueService.soft_delete_issue(
        db=db,
        issue_id=issue_id,
        current_user=current_user,
        tenant_id=tenant_id,
    )
    return None


# ==========================================
# Issue Comments Endpoints
# ==========================================

@router.post(
    "/{issue_id}/comments",
    response_model=IssueCommentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Add comment to issue"
)
def create_comment(
    issue_id: UUID,
    data: IssueCommentCreate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "issue:comment", "comment:create", "issue:manage")),
    db: Session = Depends(get_db),
):
    return IssueCommentService.create_comment(
        db=db,
        issue_id=issue_id,
        data=data,
        current_user=current_user,
        tenant_id=tenant_id,
    )


@router.get(
    "/{issue_id}/comments",
    response_model=List[IssueCommentResponse],
    summary="List comments for an issue"
)
def list_comments(
    issue_id: UUID,
    include_internal: bool = Query(True, description="Include internal team comments"),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(
        require_any_permission(
            "admin",
            "issue:read",
            "issue:create",
            "issue:update",
            "issue:delete",
            "issue:transition",
            "issue:comment",
            "issue:manage",
        )
    ),
    db: Session = Depends(get_db),
):
    return IssueCommentService.list_comments(
        db=db,
        issue_id=issue_id,
        tenant_id=tenant_id,
        include_internal=include_internal,
        limit=limit,
        offset=offset,
        current_user=current_user,
    )


@router.put(
    "/comments/{comment_id}",
    response_model=IssueCommentResponse,
    summary="Update comment body"
)
def update_comment(
    comment_id: UUID,
    data: IssueCommentUpdate,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "issue:comment", "comment:create", "issue:manage")),
    db: Session = Depends(get_db),
):
    return IssueCommentService.update_comment(
        db=db,
        comment_id=comment_id,
        data=data,
        current_user=current_user,
        tenant_id=tenant_id,
    )


@router.delete(
    "/comments/{comment_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete comment"
)
def delete_comment(
    comment_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "issue:comment", "comment:create", "issue:manage")),
    db: Session = Depends(get_db),
):
    IssueCommentService.delete_comment(
        db=db,
        comment_id=comment_id,
        current_user=current_user,
        tenant_id=tenant_id,
    )
    return None


# ==========================================
# Issue History Endpoints
# ==========================================

@router.get(
    "/{issue_id}/history",
    response_model=List[IssueHistoryResponse],
    summary="Get issue change history"
)
def list_history(
    issue_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(
        require_any_permission(
            "admin",
            "issue:read",
            "issue:create",
            "issue:update",
            "issue:delete",
            "issue:transition",
            "issue:comment",
            "issue:manage",
        )
    ),
    db: Session = Depends(get_db),
):
    return IssueHistoryService.list_history(
        db=db,
        issue_id=issue_id,
        tenant_id=tenant_id,
        current_user=current_user,
    )


@router.get(
    "/{issue_id}/time-logs",
    response_model=List[TimeLogResponse],
    summary="Get all work time logs for an issue or bug"
)
def list_issue_time_logs(
    issue_id: UUID,
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(
        require_any_permission(
            "admin",
            "issue:read",
            "issue:create",
            "issue:update",
            "issue:delete",
            "issue:transition",
            "issue:comment",
            "issue:manage",
            "timesheet:read",
            "timesheet:write",
            "timesheet:approve",
            "timesheet:manage",
        )
    ),
    db: Session = Depends(get_db),
):
    IssueService.get_issue_by_id(db=db, issue_id=issue_id, tenant_id=tenant_id, current_user=current_user)
    return TimeLogService.list_time_logs(
        tenant_id=tenant_id,
        db=db,
        issue_id=issue_id,
        current_user=current_user,
    )

