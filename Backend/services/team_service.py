"""
Team management service — CRUD for tenant teams and their members.
"""
from uuid import UUID
from typing import Optional
from sqlalchemy.orm import Session
from sqlalchemy import func
from fastapi import HTTPException, status

from models.team import Team, TeamMember
from models.user import User


class TeamService:

    @staticmethod
    def _parse_optional_uuid(raw_value, field_name: str) -> Optional[UUID]:
        if raw_value is None or raw_value == "":
            return None
        if isinstance(raw_value, UUID):
            return raw_value
        try:
            return UUID(str(raw_value))
        except (ValueError, TypeError):
            raise HTTPException(status_code=422, detail=f"Invalid UUID for {field_name}")

    @staticmethod
    def _parse_unique_member_ids(raw_ids) -> list[UUID]:
        if raw_ids is None:
            return []
        if not isinstance(raw_ids, list):
            raise HTTPException(status_code=422, detail="member_ids must be a list of UUIDs")
        seen: set[UUID] = set()
        parsed: list[UUID] = []
        for idx, raw in enumerate(raw_ids):
            uid = TeamService._parse_optional_uuid(raw, f"member_ids[{idx}]")
            if uid is not None and uid not in seen:
                seen.add(uid)
                parsed.append(uid)
        return parsed

    @staticmethod
    def _ensure_users_not_in_other_teams(
        db: Session,
        tenant_id: UUID,
        user_ids: list[UUID],
        exclude_team_id: Optional[UUID] = None,
    ) -> None:
        if not user_ids:
            return
        q = (
            db.query(TeamMember, Team, User)
            .join(Team, TeamMember.team_id == Team.id)
            .join(User, TeamMember.user_id == User.id)
            .filter(
                Team.tenant_id == tenant_id,
                TeamMember.user_id.in_(user_ids),
            )
        )
        if exclude_team_id is not None:
            q = q.filter(TeamMember.team_id != exclude_team_id)
        conflict = q.first()
        if conflict:
            _, other_team, conflict_user = conflict
            user_name = f"{conflict_user.first_name or ''} {conflict_user.last_name or ''}".strip() or conflict_user.email
            raise HTTPException(
                status_code=409,
                detail=f"{user_name} is already a member of team '{other_team.name}'. Each user can belong to only one team.",
            )

    @staticmethod
    def list_teams(tenant_id: UUID, search: Optional[str], db: Session) -> list[dict]:
        q = db.query(Team).filter(Team.tenant_id == tenant_id)
        if search:
            q = q.filter(Team.name.ilike(f"%{search}%"))
        teams = q.order_by(Team.name).all()
        return [TeamService._to_dict(t, db, include_members=True) for t in teams]

    @staticmethod
    def get_team(team_id: UUID, tenant_id: UUID, db: Session) -> dict:
        t = db.query(Team).filter(Team.id == team_id, Team.tenant_id == tenant_id).first()
        if not t:
            raise HTTPException(status_code=404, detail="Team not found")
        return TeamService._to_dict(t, db, include_members=True)

    @staticmethod
    def create_team(data: dict, tenant_id: UUID, created_by: UUID, db: Session) -> dict:
        name = (data.get("name") or "").strip()
        if not name:
            raise HTTPException(status_code=422, detail="Team name is required")
        existing = db.query(Team).filter(
            Team.tenant_id == tenant_id,
            func.lower(Team.name) == name.lower()
        ).first()
        if existing:
            raise HTTPException(status_code=409, detail=f"A team named '{name}' already exists")

        member_ids = TeamService._parse_unique_member_ids(data.get("member_ids"))
        TeamService._ensure_users_not_in_other_teams(db, tenant_id, member_ids)
        lead_uuid = TeamService._parse_optional_uuid(data.get("lead_id"), "lead_id")

        team = Team(
            tenant_id=tenant_id,
            name=name,
            description=(data.get("description") or "").strip() or None,
            is_active=data.get("is_active", True),
            created_by=created_by,
        )
        db.add(team)
        db.flush()

        for uid in member_ids:
            user = db.query(User).filter(User.id == uid, User.tenant_id == tenant_id).first()
            if user:
                db.add(TeamMember(team_id=team.id, user_id=user.id, is_lead=(user.id == lead_uuid)))

        db.commit()
        db.refresh(team)
        return TeamService._to_dict(team, db, include_members=True)

    @staticmethod
    def update_team(team_id: UUID, data: dict, tenant_id: UUID, db: Session) -> dict:
        team = db.query(Team).filter(Team.id == team_id, Team.tenant_id == tenant_id).first()
        if not team:
            raise HTTPException(status_code=404, detail="Team not found")

        if "name" in data and data["name"]:
            new_name = data["name"].strip()
            dup = db.query(Team).filter(
                Team.tenant_id == tenant_id,
                func.lower(Team.name) == new_name.lower(),
                Team.id != team_id,
            ).first()
            if dup:
                raise HTTPException(status_code=409, detail=f"A team named '{new_name}' already exists")
            team.name = new_name

        if "description" in data:
            team.description = (data["description"] or "").strip() or None
        if "is_active" in data:
            team.is_active = bool(data["is_active"])

        # Replace members if provided
        if "member_ids" in data:
            member_ids = TeamService._parse_unique_member_ids(data.get("member_ids"))
            TeamService._ensure_users_not_in_other_teams(
                db, tenant_id, member_ids, exclude_team_id=team_id
            )
            lead_uuid = TeamService._parse_optional_uuid(data.get("lead_id"), "lead_id")
            db.query(TeamMember).filter(TeamMember.team_id == team_id).delete()
            db.flush()
            for uid in member_ids:
                user = db.query(User).filter(User.id == uid, User.tenant_id == tenant_id).first()
                if user:
                    db.add(TeamMember(team_id=team.id, user_id=user.id, is_lead=(user.id == lead_uuid)))

        db.commit()
        db.refresh(team)
        return TeamService._to_dict(team, db, include_members=True)

    @staticmethod
    def delete_team(team_id: UUID, tenant_id: UUID, db: Session) -> None:
        team = db.query(Team).filter(Team.id == team_id, Team.tenant_id == tenant_id).first()
        if not team:
            raise HTTPException(status_code=404, detail="Team not found")
        db.delete(team)
        db.commit()

    @staticmethod
    def add_member(team_id: UUID, user_id: UUID, is_lead: bool, tenant_id: UUID, db: Session) -> dict:
        team = db.query(Team).filter(Team.id == team_id, Team.tenant_id == tenant_id).first()
        if not team:
            raise HTTPException(status_code=404, detail="Team not found")
        user = db.query(User).filter(User.id == user_id, User.tenant_id == tenant_id).first()
        if not user:
            raise HTTPException(status_code=404, detail="User not found")
        existing = db.query(TeamMember).filter(TeamMember.team_id == team_id, TeamMember.user_id == user_id).first()
        if existing:
            raise HTTPException(status_code=409, detail="User is already a member of this team")
        TeamService._ensure_users_not_in_other_teams(
            db, tenant_id, [user_id], exclude_team_id=team_id
        )
        db.add(TeamMember(team_id=team_id, user_id=user_id, is_lead=is_lead))
        db.commit()
        return TeamService._to_dict(team, db, include_members=True)

    @staticmethod
    def remove_member(team_id: UUID, user_id: UUID, tenant_id: UUID, db: Session) -> None:
        team = db.query(Team).filter(Team.id == team_id, Team.tenant_id == tenant_id).first()
        if not team:
            raise HTTPException(status_code=404, detail="Team not found")
        member = db.query(TeamMember).filter(TeamMember.team_id == team_id, TeamMember.user_id == user_id).first()
        if not member:
            raise HTTPException(status_code=404, detail="User is not a member of this team")
        db.delete(member)
        db.commit()

    @staticmethod
    def _to_dict(team: Team, db: Session, include_members: bool = False) -> dict:
        member_count = db.query(TeamMember).filter(TeamMember.team_id == team.id).count()
        result: dict = {
            "id": str(team.id),
            "tenant_id": str(team.tenant_id),
            "name": team.name,
            "description": team.description,
            "is_active": team.is_active,
            "created_by": str(team.created_by) if team.created_by else None,
            "members_count": member_count,
            "created_at": team.created_at.isoformat(),
            "updated_at": team.updated_at.isoformat(),
        }
        if include_members:
            members = db.query(TeamMember).filter(TeamMember.team_id == team.id).all()
            result["members"] = []
            for m in members:
                u = db.query(User).filter(User.id == m.user_id).first()
                if u:
                    result["members"].append({
                        "user_id": str(u.id),
                        "name": f"{u.first_name} {u.last_name}".strip() or u.email,
                        "email": u.email,
                        "is_lead": m.is_lead,
                        "joined_at": m.joined_at.isoformat(),
                    })
        return result
