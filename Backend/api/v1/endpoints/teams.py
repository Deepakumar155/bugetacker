"""
Teams API endpoints — Tenant-scoped team management.
"""
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import get_current_tenant_id, require_any_permission
from models.user import User
from services.team_service import TeamService
from services.audit_service import AuditService

router = APIRouter()

TEAM_READ_PERMISSIONS = (
    "admin",
    "team:read",
    "team:create",
    "team:update",
    "team:delete",
    "team:manage",
    "project:create",
    "project:update",
    "project:manage",
    "issue:create",
    "issue:update",
    "issue:manage",
)


@router.get("", summary="List teams for this tenant")
def list_teams(
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*TEAM_READ_PERMISSIONS)),
):
    return TeamService.list_teams(tenant_id, search, db)


@router.post("", status_code=status.HTTP_201_CREATED, summary="Create a team")
def create_team(
    body: dict,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "team:create", "team:manage")),
):
    team = TeamService.create_team(body, tenant_id, current_user.id, db)
    AuditService.log(
        db,
        action="team.created",
        scope="tenant",
        category="iam",
        user=current_user,
        tenant_id=tenant_id,
        severity="info",
        entity_type="team",
        entity_id=team.get("id") if isinstance(team, dict) else getattr(team, "id", None),
        entity_name=team.get("name") if isinstance(team, dict) else getattr(team, "name", body.get("name")),
        summary=f"Created team '{body.get('name', '')}'",
        new_values={"name": body.get("name"), "description": body.get("description")},
        status_code=201,
        commit=True,
    )
    return team


@router.get("/{team_id}", summary="Get team detail with members")
def get_team(
    team_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*TEAM_READ_PERMISSIONS)),
):
    return TeamService.get_team(team_id, tenant_id, db)


@router.put("/{team_id}", summary="Update team name, description, or members")
def update_team(
    team_id: UUID,
    body: dict,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "team:update", "team:manage")),
):
    team = TeamService.update_team(team_id, body, tenant_id, db)
    AuditService.log(
        db,
        action="team.updated",
        scope="tenant",
        category="iam",
        user=current_user,
        tenant_id=tenant_id,
        severity="info",
        entity_type="team",
        entity_id=team_id,
        entity_name=team.get("name") if isinstance(team, dict) else getattr(team, "name", None),
        summary=f"Updated team '{team.get('name') if isinstance(team, dict) else team_id}'",
        new_values=body,
        status_code=200,
        commit=True,
    )
    return team


@router.delete("/{team_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete a team")
def delete_team(
    team_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "team:delete", "team:manage")),
):
    TeamService.delete_team(team_id, tenant_id, db)
    AuditService.log(
        db,
        action="team.deleted",
        scope="tenant",
        category="iam",
        user=current_user,
        tenant_id=tenant_id,
        severity="warning",
        entity_type="team",
        entity_id=team_id,
        summary=f"Deleted team {team_id}",
        status_code=204,
        commit=True,
    )


@router.post("/{team_id}/members", summary="Add a member to a team")
def add_member(
    team_id: UUID,
    body: dict,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "team:update", "team:manage")),
):
    raw_user_id = body.get("user_id")
    try:
        user_id = UUID(str(raw_user_id or ""))
    except (ValueError, TypeError):
        raise HTTPException(status_code=422, detail="Valid user_id UUID is required")
    is_lead = bool(body.get("is_lead", False))
    result = TeamService.add_member(team_id, user_id, is_lead, tenant_id, db)
    AuditService.log(
        db,
        action="team.member_added",
        scope="tenant",
        category="iam",
        user=current_user,
        tenant_id=tenant_id,
        severity="info",
        entity_type="team",
        entity_id=team_id,
        summary=f"Added user {user_id} to team {team_id}",
        new_values={"user_id": str(user_id), "is_lead": is_lead},
        status_code=200,
        commit=True,
    )
    return result


@router.delete("/{team_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Remove a member from a team")
def remove_member(
    team_id: UUID,
    user_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "team:update", "team:manage")),
):
    TeamService.remove_member(team_id, user_id, tenant_id, db)
    AuditService.log(
        db,
        action="team.member_removed",
        scope="tenant",
        category="iam",
        user=current_user,
        tenant_id=tenant_id,
        severity="info",
        entity_type="team",
        entity_id=team_id,
        summary=f"Removed user {user_id} from team {team_id}",
        old_values={"user_id": str(user_id)},
        status_code=204,
        commit=True,
    )
