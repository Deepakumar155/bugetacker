"""
Record-level access scoping helpers for Projects, Issues/Bugs, Test Management,
Test Runs, Attachments, and Analytics.

Rules:
- Workspace Admins (Platform Admin or active Tenant Admin / 'admin' / '*' role)
  have unrestricted access within the tenant.
- Non-admin users can access a Project only if they are its owner, creator,
  an active ProjectMember, or an active member of an assigned ProjectTeam.
- Non-admin users can access an Issue/Bug only if they are its reporter,
  direct assignee (assignee_id or IssueAssignee), a member of an assigned
  IssueTeam, the Project Owner of that issue's project, or a pending Workflow
  Approver on that issue. Unassigned bugs remain visible only to Reporter,
  Project Owner, and Admins.
"""
from typing import Optional, Set
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from core.dependencies import TENANT_ADMIN_ROLE_NAMES
from models.issue import Issue, IssueAssignee, IssueTeam
from models.project import Project, ProjectMember, ProjectTeam
from models.team import Team, TeamMember
from models.user import User
from models.workflow import WorkflowApproval


def is_workspace_admin(user: Optional[User]) -> bool:
    """Return True if the user bypasses record-level visibility scoping."""
    if not user:
        return False
    if user.is_platform_admin:
        return True
    role = getattr(user, "role", None)
    if not role or not role.is_active:
        return False
    role_name = (role.role_name or "").strip().lower()
    perms = role.permissions or {}
    return (
        role_name in TENANT_ADMIN_ROLE_NAMES
        or perms.get("admin") is True
        or perms.get("*") is True
    )


def get_user_team_ids(db: Session, user_id: UUID, tenant_id: UUID) -> Set[UUID]:
    """Return IDs of all active teams in the tenant that the user belongs to."""
    rows = (
        db.query(TeamMember.team_id)
        .join(Team, Team.id == TeamMember.team_id)
        .filter(
            Team.tenant_id == tenant_id,
            Team.is_active.is_(True),
            TeamMember.user_id == user_id,
        )
        .all()
    )
    return {row[0] for row in rows}


def get_owned_project_ids(db: Session, user: Optional[User], tenant_id: UUID) -> Set[UUID]:
    """Return IDs of tenant projects where the user is project_owner_id."""
    if not user:
        return set()
    rows = (
        db.query(Project.id)
        .filter(
            Project.tenant_id == tenant_id,
            Project.project_owner_id == user.id,
        )
        .all()
    )
    return {row[0] for row in rows}


def get_accessible_project_ids(
    db: Session,
    user: Optional[User],
    tenant_id: UUID,
) -> Optional[Set[UUID]]:
    """
    Return the set of project IDs accessible to a non-admin user, or None when
    the user is a workspace admin (meaning all tenant projects are allowed).
    """
    if not user:
        return set()
    if is_workspace_admin(user):
        return None

    team_ids = get_user_team_ids(db, user.id, tenant_id)

    direct_rows = (
        db.query(Project.id)
        .filter(
            Project.tenant_id == tenant_id,
            or_(
                Project.project_owner_id == user.id,
                Project.created_by == user.id,
            ),
        )
        .all()
    )
    member_rows = (
        db.query(ProjectMember.project_id)
        .join(Project, Project.id == ProjectMember.project_id)
        .filter(
            Project.tenant_id == tenant_id,
            ProjectMember.user_id == user.id,
            ProjectMember.is_active.is_(True),
        )
        .all()
    )

    accessible: Set[UUID] = {r[0] for r in direct_rows} | {r[0] for r in member_rows}
    if team_ids:
        team_rows = (
            db.query(ProjectTeam.project_id)
            .join(Project, Project.id == ProjectTeam.project_id)
            .filter(
                Project.tenant_id == tenant_id,
                ProjectTeam.team_id.in_(team_ids),
            )
            .all()
        )
        accessible |= {r[0] for r in team_rows}

    return accessible


def ensure_project_access(
    db: Session,
    user: Optional[User],
    tenant_id: UUID,
    project_id: UUID,
) -> None:
    """Raise HTTP 403 if a non-admin user is not assigned to the project."""
    if not user:
        return
    accessible = get_accessible_project_ids(db, user, tenant_id)
    if accessible is not None and project_id not in accessible:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You are not assigned to this project.",
        )


def _get_issue_access_context(
    db: Session,
    user: User,
    tenant_id: UUID,
):
    team_ids = get_user_team_ids(db, user.id, tenant_id)
    owned_project_ids = get_owned_project_ids(db, user, tenant_id)

    assigned_issue_ids = {
        r[0]
        for r in db.query(IssueAssignee.issue_id)
        .filter(
            IssueAssignee.tenant_id == tenant_id,
            IssueAssignee.user_id == user.id,
        )
        .all()
    }
    team_issue_ids: Set[UUID] = set()
    if team_ids:
        team_issue_ids = {
            r[0]
            for r in db.query(IssueTeam.issue_id)
            .filter(
                IssueTeam.tenant_id == tenant_id,
                IssueTeam.team_id.in_(team_ids),
            )
            .all()
        }

    approval_filters = [WorkflowApproval.approver_user_id == user.id]
    if user.role_id:
        approval_filters.append(WorkflowApproval.approver_role_id == user.role_id)
    approval_issue_ids = {
        r[0]
        for r in db.query(WorkflowApproval.issue_id)
        .filter(
            WorkflowApproval.tenant_id == tenant_id,
            WorkflowApproval.approval_status == "PENDING",
            WorkflowApproval.issue_id.isnot(None),
            or_(*approval_filters),
        )
        .all()
    }

    return owned_project_ids, assigned_issue_ids | team_issue_ids | approval_issue_ids


def apply_issue_visibility_filter(
    query,
    db: Session,
    user: Optional[User],
    tenant_id: UUID,
):
    """Filter an Issue SQLAlchemy query down to records visible to the user."""
    if not user or is_workspace_admin(user):
        return query

    owned_project_ids, extra_issue_ids = _get_issue_access_context(db, user, tenant_id)

    conditions = [
        Issue.reporter_id == user.id,
        Issue.assignee_id == user.id,
    ]
    if extra_issue_ids:
        conditions.append(Issue.id.in_(extra_issue_ids))
    if owned_project_ids:
        conditions.append(Issue.project_id.in_(owned_project_ids))

    return query.filter(or_(*conditions))


def can_access_issue(
    db: Session,
    user: Optional[User],
    tenant_id: UUID,
    issue: Issue,
) -> bool:
    """Return True if user is allowed to view/interact with the given Issue."""
    if not user or is_workspace_admin(user):
        return True
    if issue.reporter_id == user.id or issue.assignee_id == user.id:
        return True
    owned_project_ids, extra_issue_ids = _get_issue_access_context(db, user, tenant_id)
    return issue.id in extra_issue_ids or issue.project_id in owned_project_ids


def ensure_issue_access(
    db: Session,
    user: Optional[User],
    tenant_id: UUID,
    issue: Issue,
) -> None:
    """Raise HTTP 403 if the user is not authorized to view or act on the issue."""
    if not can_access_issue(db, user, tenant_id, issue):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: This issue is visible only to its assigned people, assigned teams, reporter, project owner, and administrators.",
        )
