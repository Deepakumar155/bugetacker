"""
Teams API endpoints — Tenant-scoped team management.
"""
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import get_current_user, get_current_tenant_id, require_tenant_admin
from models.user import User
from services.team_service import TeamService

router = APIRouter()


@router.get("", summary="List teams for this tenant")
def list_teams(
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(get_current_user),
):
    return TeamService.list_teams(tenant_id, search, db)


@router.post("", status_code=status.HTTP_201_CREATED, summary="Create a team")
def create_team(
    body: dict,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_tenant_admin),
):
    return TeamService.create_team(body, tenant_id, current_user.id, db)


@router.get("/{team_id}", summary="Get team detail with members")
def get_team(
    team_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(get_current_user),
):
    return TeamService.get_team(team_id, tenant_id, db)


@router.put("/{team_id}", summary="Update team name, description, or members")
def update_team(
    team_id: UUID,
    body: dict,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_tenant_admin),
):
    return TeamService.update_team(team_id, body, tenant_id, db)


@router.delete("/{team_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete a team")
def delete_team(
    team_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_tenant_admin),
):
    TeamService.delete_team(team_id, tenant_id, db)


@router.post("/{team_id}/members", summary="Add a member to a team")
def add_member(
    team_id: UUID,
    body: dict,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_tenant_admin),
):
    user_id = UUID(body.get("user_id"))
    is_lead = bool(body.get("is_lead", False))
    return TeamService.add_member(team_id, user_id, is_lead, tenant_id, db)


@router.delete("/{team_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Remove a member from a team")
def remove_member(
    team_id: UUID,
    user_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_tenant_admin),
):
    TeamService.remove_member(team_id, user_id, tenant_id, db)
