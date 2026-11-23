"""
Projects API endpoints.
Provides tenant-scoped CRUD for the projects table matching user specification and form design.
"""
from typing import Optional, List
from uuid import UUID, uuid4
import re
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from sqlalchemy import func, or_, text

from core.database import get_db
from core.dependencies import get_current_user, get_current_tenant_id, require_tenant_admin
from models.user import User
from models.team import Team
from models.project import (
    Project,
    ProjectMember,
    ProjectTeam,
    ProjectType,
    ProjectMethodology,
    ProjectStatus,
    ProjectPriority,
    Sprint,
    Milestone,
    ProjectModule,
)
from models.issue import Issue
from models.test_management import TestCase
from schemas.project import (
    ProjectCreate,
    ProjectUpdate,
    ProjectResponse,
    PaginatedProjectsResponse,
    ProjectMetaOptionsResponse,
    MasterDataOptionItem,
    UserOptionItem,
    ProjectTeamItem,
    SprintCreate,
    SprintUpdate,
    SprintResponse,
    MilestoneCreate,
    MilestoneResponse,
    ProjectModuleCreate,
    ProjectModuleResponse,
)

router = APIRouter()


def _slug_from_name(name: str) -> str:
    slug = name.lower().strip()
    slug = re.sub(r"[^a-z0-9]+", "-", slug)
    slug = slug.strip("-")
    return slug[:100]


def _resolve_project_status_id(
    db: Session,
    provided_status_id: Optional[UUID],
    preferred_name: str = "Not started",
    tenant_id: Optional[UUID] = None,
) -> UUID:
    if provided_status_id is not None:
        st = db.query(ProjectStatus).filter(ProjectStatus.id == provided_status_id).first()
        if not st:
            raise HTTPException(status_code=404, detail="Project status not found")
        if st.tenant_id is not None and tenant_id is not None and st.tenant_id != tenant_id:
            raise HTTPException(status_code=400, detail="Project status belongs to another tenant")
        return st.id

    q = db.query(ProjectStatus).filter(ProjectStatus.is_active.is_(True))
    if tenant_id is not None:
        q = q.filter(or_(ProjectStatus.tenant_id == tenant_id, ProjectStatus.tenant_id.is_(None)))

    preferred = q.filter(func.lower(ProjectStatus.name) == preferred_name.lower()).first()
    if preferred:
        return preferred.id

    fallback = q.order_by(ProjectStatus.created_at.asc()).first()
    if not fallback:
        raise HTTPException(status_code=400, detail="No active project status configured")
    return fallback.id


def _build_project_response(db: Session, p: Project) -> ProjectResponse:
    # Resolve names
    methodology_name = p.methodology.name if p.methodology else None
    type_name = p.project_type.name if p.project_type else None
    status_name = p.status_obj.name if p.status_obj else None
    priority_name = p.priority_obj.name if p.priority_obj else None
    owner_name = f"{p.owner.first_name} {p.owner.last_name}".strip() if p.owner else None
    members_count = len(p.members) if p.members else 0

    teams_list = []
    for pt in getattr(p, "teams", []):
        if pt.team:
            teams_list.append(
                ProjectTeamItem(
                    id=pt.id,
                    team_id=pt.team_id,
                    team_name=pt.team.name,
                    description=pt.team.description,
                    members_count=len(pt.team.members) if pt.team.members else 0,
                    assigned_date=pt.assigned_date,
                )
            )

    bugs_count = db.query(Issue).filter(
        Issue.project_id == p.id,
        Issue.tenant_id == p.tenant_id,
        Issue.is_deleted.is_(False)
    ).count()

    test_cases_count = db.query(TestCase).filter(
        TestCase.project_id == p.id,
        TestCase.tenant_id == p.tenant_id,
        TestCase.is_deleted.is_(False)
    ).count()

    return ProjectResponse(
        id=p.id,
        tenant_id=p.tenant_id,
        project_code=p.project_code,
        project_name=p.project_name or p.name,
        name=p.name,
        slug=p.slug,
        description=p.description,
        methodology_id=p.methodology_id,
        methodology_name=methodology_name,
        project_type_id=p.project_type_id,
        project_type_name=type_name,
        status_id=p.status_id,
        status_name=status_name,
        priority_id=p.priority_id,
        priority_name=priority_name,
        project_owner_id=p.project_owner_id,
        project_owner_name=owner_name,
        start_date=p.start_date,
        end_date=p.end_date,
        budget=p.budget,
        billing_type=p.billing_type,
        health_status=p.health_status,
        is_active=p.is_active,
        created_by=p.created_by,
        created_at=p.created_at,
        updated_at=p.updated_at,
        members_count=members_count,
        teams_count=len(teams_list),
        bugs_count=bugs_count,
        test_cases_count=test_cases_count,
        teams=teams_list,
    )


@router.get("/meta/options", response_model=ProjectMetaOptionsResponse)
def get_project_meta_options(
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(get_current_user),
):
    """Returns all master data options, team members and tenant teams to populate the New Project form."""
    methodologies = db.query(ProjectMethodology).filter(
        or_(ProjectMethodology.tenant_id == tenant_id, ProjectMethodology.tenant_id.is_(None)),
        ProjectMethodology.is_active.is_(True)
    ).all()

    types = db.query(ProjectType).filter(
        or_(ProjectType.tenant_id == tenant_id, ProjectType.tenant_id.is_(None)),
        ProjectType.is_active.is_(True)
    ).all()

    statuses = db.query(ProjectStatus).filter(
        or_(ProjectStatus.tenant_id == tenant_id, ProjectStatus.tenant_id.is_(None)),
        ProjectStatus.is_active.is_(True)
    ).all()

    priorities = db.query(ProjectPriority).filter(
        or_(ProjectPriority.tenant_id == tenant_id, ProjectPriority.tenant_id.is_(None)),
        ProjectPriority.is_active.is_(True)
    ).all()

    users = db.query(User).filter(
        User.tenant_id == tenant_id,
        User.is_active.is_(True)
    ).all()

    teams = db.query(Team).filter(
        Team.tenant_id == tenant_id,
        Team.is_active.is_(True)
    ).all()

    return ProjectMetaOptionsResponse(
        methodologies=[MasterDataOptionItem(id=m.id, name=m.name) for m in methodologies],
        types=[MasterDataOptionItem(id=t.id, name=t.name) for t in types],
        statuses=[MasterDataOptionItem(id=s.id, name=s.name) for s in statuses],
        priorities=[MasterDataOptionItem(id=p.id, name=p.name) for p in priorities],
        users=[
            UserOptionItem(
                id=u.id,
                name=f"{u.first_name} {u.last_name}".strip() or u.email,
                email=u.email
            )
            for u in users
        ],
        teams=[MasterDataOptionItem(id=t.id, name=t.name) for t in teams],
    )


@router.get("", response_model=PaginatedProjectsResponse)
def list_projects(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    search: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Project).filter(Project.tenant_id == tenant_id)

    if search:
        search_filter = f"%{search}%"
        q = q.filter(
            or_(
                Project.name.ilike(search_filter),
                Project.project_name.ilike(search_filter),
                Project.project_code.ilike(search_filter),
                Project.slug.ilike(search_filter),
            )
        )

    if status and status != "all":
        is_active = status == "active"
        q = q.filter(Project.is_active == is_active)

    total = q.count()
    offset = (page - 1) * limit
    projects = q.order_by(Project.created_at.desc()).offset(offset).limit(limit).all()

    items = [_build_project_response(db, p) for p in projects]
    return PaginatedProjectsResponse(items=items, total=total, page=page, limit=limit)


@router.post("", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
def create_project(
    body: ProjectCreate,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_tenant_admin),
):
    # Support both project_name/name and project_code/key/slug
    proj_name = (body.project_name or body.name or "Untitled Project").strip()
    proj_code = (body.project_code or body.key or body.slug or _slug_from_name(proj_name)).strip().upper()
    slug = _slug_from_name(proj_code)

    # Check uniqueness of slug within tenant
    existing = db.query(Project).filter(
        Project.tenant_id == tenant_id,
        or_(Project.slug == slug, Project.project_code == proj_code)
    ).first()
    if existing:
        slug = f"{slug}-{str(uuid4())[:6]}"
        proj_code = f"{proj_code}-{str(uuid4())[:4]}".upper()

    is_active = True
    if body.status and body.status not in ("active",):
        is_active = False

    owner_id = body.project_owner_id or current_user.id

    new_project = Project(
        tenant_id=tenant_id,
        name=proj_name,
        project_name=proj_name,
        slug=slug,
        project_code=proj_code,
        description=body.description,
        methodology_id=body.methodology_id,
        project_type_id=body.project_type_id,
        status_id=body.status_id,
        priority_id=body.priority_id,
        project_owner_id=owner_id,
        start_date=body.start_date,
        end_date=body.end_date,
        budget=body.budget,
        billing_type=body.billing_type,
        health_status=body.health_status or "On Track",
        is_active=is_active,
        settings=body.settings or {},
        created_by=current_user.id,
    )
    db.add(new_project)
    db.flush()

    # Assign team members
    member_ids = set(body.team_member_ids or [])
    if owner_id:
        member_ids.add(owner_id)

    for uid in member_ids:
        # Check if user belongs to tenant
        u = db.query(User).filter(User.id == uid, User.tenant_id == tenant_id).first()
        if u:
            role_label = "Project Owner" if uid == owner_id else "Member"
            pm = ProjectMember(
                tenant_id=tenant_id,
                project_id=new_project.id,
                user_id=uid,
                role_id=u.role_id,
                project_role=role_label,
                is_active=True,
            )
            db.add(pm)

    # Assign multiple teams
    for tid in (body.team_ids or []):
        team = db.query(Team).filter(Team.id == tid, Team.tenant_id == tenant_id).first()
        if team:
            pt = ProjectTeam(
                tenant_id=tenant_id,
                project_id=new_project.id,
                team_id=tid,
            )
            db.add(pt)

    db.commit()
    db.refresh(new_project)

    return _build_project_response(db, new_project)


@router.get("/{project_id}", response_model=ProjectResponse)
def get_project(
    project_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(get_current_user),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    return _build_project_response(db, p)


@router.patch("/{project_id}", response_model=ProjectResponse)
def update_project(
    project_id: UUID,
    body: ProjectUpdate,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_tenant_admin),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")

    if body.name is not None:
        p.name = body.name.strip()
        p.project_name = body.name.strip()
    if body.project_name is not None:
        p.project_name = body.project_name.strip()
        p.name = body.project_name.strip()
    if body.project_code is not None:
        p.project_code = body.project_code.strip().upper()
    if body.description is not None:
        p.description = body.description
    if body.methodology_id is not None:
        p.methodology_id = body.methodology_id
    if body.project_type_id is not None:
        p.project_type_id = body.project_type_id
    if body.status_id is not None:
        p.status_id = body.status_id
    if body.priority_id is not None:
        p.priority_id = body.priority_id
    if body.project_owner_id is not None:
        p.project_owner_id = body.project_owner_id
    if body.start_date is not None:
        p.start_date = body.start_date
    if body.end_date is not None:
        p.end_date = body.end_date
    if body.budget is not None:
        p.budget = body.budget
    if body.billing_type is not None:
        p.billing_type = body.billing_type
    if body.health_status is not None:
        p.health_status = body.health_status
    if body.is_active is not None:
        p.is_active = body.is_active
    elif body.status is not None:
        p.is_active = body.status == "active"
    if body.settings is not None:
        p.settings = body.settings

    if body.team_ids is not None:
        db.query(ProjectTeam).filter(ProjectTeam.project_id == p.id).delete()
        for tid in body.team_ids:
            team = db.query(Team).filter(Team.id == tid, Team.tenant_id == tenant_id).first()
            if team:
                pt = ProjectTeam(
                    tenant_id=tenant_id,
                    project_id=p.id,
                    team_id=tid,
                )
                db.add(pt)

    db.commit()
    db.refresh(p)
    return _build_project_response(db, p)


# ============================================================================
# Project Teams Sub-endpoints
# ============================================================================

@router.get("/{project_id}/teams", response_model=List[ProjectTeamItem])
def list_project_teams(
    project_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(get_current_user),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")

    res = []
    for pt in getattr(p, "teams", []):
        if pt.team:
            res.append(
                ProjectTeamItem(
                    id=pt.id,
                    team_id=pt.team_id,
                    team_name=pt.team.name,
                    description=pt.team.description,
                    members_count=len(pt.team.members) if pt.team.members else 0,
                    assigned_date=pt.assigned_date,
                )
            )
    return res


@router.post("/{project_id}/teams/{team_id}", response_model=ProjectTeamItem, status_code=status.HTTP_201_CREATED)
def add_team_to_project(
    project_id: UUID,
    team_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_tenant_admin),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    team = db.query(Team).filter(Team.id == team_id, Team.tenant_id == tenant_id).first()
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")

    existing = db.query(ProjectTeam).filter(ProjectTeam.project_id == project_id, ProjectTeam.team_id == team_id).first()
    if existing:
        return ProjectTeamItem(
            id=existing.id,
            team_id=existing.team_id,
            team_name=team.name,
            description=team.description,
            members_count=len(team.members) if team.members else 0,
            assigned_date=existing.assigned_date,
        )

    pt = ProjectTeam(
        tenant_id=tenant_id,
        project_id=project_id,
        team_id=team_id,
    )
    db.add(pt)
    db.commit()
    db.refresh(pt)

    return ProjectTeamItem(
        id=pt.id,
        team_id=pt.team_id,
        team_name=team.name,
        description=team.description,
        members_count=len(team.members) if team.members else 0,
        assigned_date=pt.assigned_date,
    )


@router.delete("/{project_id}/teams/{team_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_team_from_project(
    project_id: UUID,
    team_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_tenant_admin),
):
    pt = db.query(ProjectTeam).filter(ProjectTeam.project_id == project_id, ProjectTeam.team_id == team_id, ProjectTeam.tenant_id == tenant_id).first()
    if pt:
        db.delete(pt)
        db.commit()
    return None


# ============================================================================
# Sprints Sub-endpoints
# ============================================================================

def _build_sprint_response(db: Session, s: Sprint) -> SprintResponse:
    status_name = s.status_obj.name if s.status_obj else None
    creator_name = None
    if s.creator:
        full_name = f"{s.creator.first_name or ''} {s.creator.last_name or ''}".strip()
        creator_name = full_name or s.creator.email
    issues_count = (
        db.query(func.count(Issue.id))
        .filter(Issue.sprint_id == s.id, Issue.is_deleted.is_(False))
        .scalar()
        or 0
    )
    return SprintResponse(
        id=s.id,
        project_id=s.project_id,
        sprint_name=s.sprint_name,
        goal=s.goal,
        start_date=s.start_date,
        end_date=s.end_date,
        status_id=s.status_id,
        status_name=status_name,
        created_by=s.created_by,
        created_by_name=creator_name,
        issues_count=issues_count,
        created_at=s.created_at,
    )


@router.get("/{project_id}/sprints", response_model=List[SprintResponse])
def list_sprints(
    project_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(get_current_user),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")

    sprints = db.query(Sprint).filter(Sprint.project_id == project_id).order_by(Sprint.start_date.desc()).all()
    return [_build_sprint_response(db, s) for s in sprints]


@router.post("/{project_id}/sprints", response_model=SprintResponse, status_code=status.HTTP_201_CREATED)
def create_sprint(
    project_id: UUID,
    body: SprintCreate,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_tenant_admin),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")

    if body.end_date < body.start_date:
        raise HTTPException(status_code=400, detail="End date cannot be earlier than start date")

    sprint = Sprint(
        project_id=project_id,
        sprint_name=body.sprint_name.strip(),
        goal=body.goal.strip() if body.goal and body.goal.strip() else None,
        start_date=body.start_date,
        end_date=body.end_date,
        status_id=_resolve_project_status_id(db, body.status_id, "Not started", tenant_id=tenant_id),
        created_by=current_user.id,
    )
    db.add(sprint)
    db.commit()
    db.refresh(sprint)
    return _build_sprint_response(db, sprint)


@router.get("/{project_id}/sprints/{sprint_id}", response_model=SprintResponse)
def get_sprint(
    project_id: UUID,
    sprint_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(get_current_user),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")

    sprint = db.query(Sprint).filter(Sprint.id == sprint_id, Sprint.project_id == project_id).first()
    if not sprint:
        raise HTTPException(status_code=404, detail="Sprint not found")
    return _build_sprint_response(db, sprint)


@router.patch("/{project_id}/sprints/{sprint_id}", response_model=SprintResponse)
def update_sprint(
    project_id: UUID,
    sprint_id: UUID,
    body: SprintUpdate,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_tenant_admin),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")

    sprint = db.query(Sprint).filter(Sprint.id == sprint_id, Sprint.project_id == project_id).first()
    if not sprint:
        raise HTTPException(status_code=404, detail="Sprint not found")

    if body.sprint_name is not None:
        cleaned_name = body.sprint_name.strip()
        if not cleaned_name:
            raise HTTPException(status_code=400, detail="Sprint name cannot be empty")
        sprint.sprint_name = cleaned_name
    if "goal" in body.model_fields_set:
        sprint.goal = body.goal.strip() if body.goal and body.goal.strip() else None
    if body.start_date is not None:
        sprint.start_date = body.start_date
    if body.end_date is not None:
        sprint.end_date = body.end_date
    if body.status_id is not None:
        sprint.status_id = _resolve_project_status_id(db, body.status_id, tenant_id=tenant_id)

    if sprint.end_date < sprint.start_date:
        raise HTTPException(status_code=400, detail="End date cannot be earlier than start date")

    db.commit()
    db.refresh(sprint)
    return _build_sprint_response(db, sprint)


@router.delete("/{project_id}/sprints/{sprint_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_sprint(
    project_id: UUID,
    sprint_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_tenant_admin),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")

    sprint = db.query(Sprint).filter(Sprint.id == sprint_id, Sprint.project_id == project_id).first()
    if not sprint:
        raise HTTPException(status_code=404, detail="Sprint not found")

    # Clear deferred test_runs.sprint_id reference; issues.sprint_id cascades to NULL via FK
    db.execute(text("UPDATE test_runs SET sprint_id = NULL WHERE sprint_id = :s"), {"s": str(sprint_id)})
    db.delete(sprint)
    db.commit()
    return None


# ============================================================================
# Milestones Sub-endpoints
# ============================================================================

@router.get("/{project_id}/milestones", response_model=List[MilestoneResponse])
def list_milestones(
    project_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(get_current_user),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")

    milestones = db.query(Milestone).filter(Milestone.project_id == project_id).order_by(Milestone.planned_start_date.asc()).all()
    res = []
    for m in milestones:
        status_name = m.status_obj.name if m.status_obj else None
        res.append(
            MilestoneResponse(
                id=m.id,
                project_id=m.project_id,
                milestone_name=m.milestone_name,
                description=m.description,
                planned_start_date=m.planned_start_date,
                planned_end_date=m.planned_end_date,
                actual_completion_date=m.actual_completion_date,
                status_id=m.status_id,
                status_name=status_name,
                created_by=m.created_by,
                created_at=m.created_at,
            )
        )
    return res


@router.post("/{project_id}/milestones", response_model=MilestoneResponse, status_code=status.HTTP_201_CREATED)
def create_milestone(
    project_id: UUID,
    body: MilestoneCreate,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_tenant_admin),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")

    status_id = _resolve_project_status_id(db, body.status_id, "Not started", tenant_id=tenant_id)
    milestone = Milestone(
        project_id=project_id,
        milestone_name=body.milestone_name.strip(),
        description=body.description,
        planned_start_date=body.planned_start_date,
        planned_end_date=body.planned_end_date,
        status_id=status_id,
        created_by=current_user.id,
    )
    db.add(milestone)
    db.commit()
    db.refresh(milestone)

    status_name = milestone.status_obj.name if milestone.status_obj else None
    return MilestoneResponse(
        id=milestone.id,
        project_id=milestone.project_id,
        milestone_name=milestone.milestone_name,
        description=milestone.description,
        planned_start_date=milestone.planned_start_date,
        planned_end_date=milestone.planned_end_date,
        actual_completion_date=milestone.actual_completion_date,
        status_id=milestone.status_id,
        status_name=status_name,
        created_by=milestone.created_by,
        created_at=milestone.created_at,
    )


# ============================================================================
# Project Modules Sub-endpoints
# ============================================================================

@router.get("/{project_id}/modules", response_model=List[ProjectModuleResponse])
def list_project_modules(
    project_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(get_current_user),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")

    modules = db.query(ProjectModule).filter(ProjectModule.project_id == project_id).order_by(ProjectModule.module_name.asc()).all()
    res = []
    for m in modules:
        status_name = m.status_obj.name if m.status_obj else None
        lead_name = f"{m.lead.first_name} {m.lead.last_name}".strip() if m.lead else None
        res.append(
            ProjectModuleResponse(
                id=m.id,
                project_id=m.project_id,
                module_code=m.module_code,
                module_name=m.module_name,
                description=m.description,
                status_id=m.status_id,
                status_name=status_name,
                module_lead_id=m.module_lead_id,
                module_lead_name=lead_name,
                created_by=m.created_by,
                created_at=m.created_at,
            )
        )
    return res


@router.post("/{project_id}/modules", response_model=ProjectModuleResponse, status_code=status.HTTP_201_CREATED)
def create_project_module(
    project_id: UUID,
    body: ProjectModuleCreate,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_tenant_admin),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")

    if body.module_lead_id is not None:
        lead = db.query(User).filter(User.id == body.module_lead_id, User.tenant_id == tenant_id).first()
        if not lead:
            raise HTTPException(status_code=400, detail="Module lead user not found in this tenant")

    status_id = _resolve_project_status_id(db, body.status_id, "In progress", tenant_id=tenant_id)
    module = ProjectModule(
        project_id=project_id,
        module_code=body.module_code.strip() if body.module_code and body.module_code.strip() else None,
        module_name=body.module_name.strip(),
        description=body.description.strip() if body.description and body.description.strip() else None,
        status_id=status_id,
        module_lead_id=body.module_lead_id,
        start_date=body.start_date,
        end_date=body.end_date,
        created_by=current_user.id,
    )
    db.add(module)
    db.commit()
    db.refresh(module)

    status_name = module.status_obj.name if module.status_obj else None
    lead_name = f"{module.lead.first_name or ''} {module.lead.last_name or ''}".strip() if module.lead else None
    return ProjectModuleResponse(
        id=module.id,
        project_id=module.project_id,
        module_code=module.module_code,
        module_name=module.module_name,
        description=module.description,
        status_id=module.status_id,
        status_name=status_name,
        module_lead_id=module.module_lead_id,
        module_lead_name=lead_name,
        created_by=module.created_by,
        created_at=module.created_at,
    )
