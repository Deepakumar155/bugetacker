"""
Projects API endpoints.
Provides tenant-scoped CRUD for the projects table matching user specification and form design.
"""
from typing import Optional, List
from uuid import UUID, uuid4
import re
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func, or_, text

from core.database import get_db
from core.access_scope import get_accessible_project_ids, ensure_project_access, ensure_user_has_any_job_permission
from core.dependencies import get_current_user, get_current_tenant_id, require_any_permission
from scripts.seed_baseline_data import ensure_default_project_lookups
from services.audit_service import AuditService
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
from models.test_management import TestSuite, TestCase
from models.test_execution import TestRun, TestExecutionResult
from models.time_log import TimeLog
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
    ProjectModuleUpdate,
    ProjectModuleResponse,
)

router = APIRouter()


def _slug_from_name(name: str) -> str:
    slug = name.lower().strip()
    slug = re.sub(r"[^a-z0-9]+", "-", slug)
    slug = slug.strip("-")
    return slug[:100]


def _project_methodology_kind(p: Project) -> str:
    name = (p.methodology.name if p.methodology else "").lower()
    if "waterfall" in name or "milestone" in name or "phase" in name:
        return "waterfall"
    return "agile"


def _validate_master_option(db: Session, model, option_id: UUID, label: str, tenant_id: Optional[UUID]) -> None:
    obj = db.query(model).filter(model.id == option_id).first()
    if not obj:
        raise HTTPException(status_code=404, detail=f"{label} not found")
    if obj.tenant_id is not None and tenant_id is not None and obj.tenant_id != tenant_id:
        raise HTTPException(status_code=400, detail=f"{label} belongs to another tenant")


def _resolve_project_status_id(
    db: Session,
    provided_status_id: Optional[UUID],
    preferred_name: str = "Not started",
    tenant_id: Optional[UUID] = None,
) -> UUID:
    if provided_status_id is not None:
        _validate_master_option(db, ProjectStatus, provided_status_id, "Project status", tenant_id)
        return provided_status_id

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
    active_member_ids = [m.user_id for m in (p.members or []) if m.is_active]
    members_count = len(active_member_ids)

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
        team_member_ids=active_member_ids,
        teams=teams_list,
    )


PROJECT_LOOKUP_PERMISSIONS = (
    "admin",
    "project:read",
    "project:create",
    "project:update",
    "project:delete",
    "project:manage",
    "issue:read",
    "issue:create",
    "issue:update",
    "issue:transition",
    "issue:comment",
    "issue:delete",
    "issue:manage",
    "test_case:read",
    "test_case:create",
    "test_case:update",
    "test_case:delete",
    "test_case:manage",
    "test_runs:read",
    "test_runs:create",
    "test_runs:update",
    "test_runs:delete",
    "test_runs:execute",
    "timesheet:read",
    "timesheet:write",
    "timesheet:approve",
    "timesheet:manage",
    "analytics:read",
    "notification_rules:read",
    "notification_rules:manage",
)
PROJECT_READ_PERMISSIONS = (
    "admin",
    "project:read",
    "project:create",
    "project:update",
    "project:delete",
    "project:manage",
)


@router.get("/meta/options", response_model=ProjectMetaOptionsResponse)
def get_project_meta_options(
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*PROJECT_LOOKUP_PERMISSIONS)),
):
    """Returns all master data options, team members and tenant teams to populate the New Project form."""
    def _fetch_active_options(model):
        return (
            db.query(model)
            .filter(
                or_(model.tenant_id == tenant_id, model.tenant_id.is_(None)),
                model.is_active.is_(True),
            )
            .all()
        )

    methodologies = _fetch_active_options(ProjectMethodology)
    types = _fetch_active_options(ProjectType)
    statuses = _fetch_active_options(ProjectStatus)
    priorities = _fetch_active_options(ProjectPriority)

    if not methodologies or not types or not statuses or not priorities:
        if ensure_default_project_lookups(db, tenant_id=tenant_id):
            if not methodologies:
                methodologies = _fetch_active_options(ProjectMethodology)
            if not types:
                types = _fetch_active_options(ProjectType)
            if not statuses:
                statuses = _fetch_active_options(ProjectStatus)
            if not priorities:
                priorities = _fetch_active_options(ProjectPriority)

    users = (
        db.query(User)
        .options(joinedload(User.role))
        .filter(
            User.tenant_id == tenant_id,
            User.is_active.is_(True),
        )
        .all()
    )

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
                email=u.email,
                role=u.role.role_name if u.role else None,
                permissions=(u.role.permissions or {}) if (u.role and u.role.is_active) else {},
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
    current_user: User = Depends(require_any_permission(*PROJECT_LOOKUP_PERMISSIONS)),
):
    q = db.query(Project).filter(Project.tenant_id == tenant_id)
    allowed_ids = get_accessible_project_ids(db, current_user, tenant_id)
    if allowed_ids is not None:
        if not allowed_ids:
            return PaginatedProjectsResponse(items=[], total=0, page=page, limit=limit)
        q = q.filter(Project.id.in_(allowed_ids))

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
    current_user: User = Depends(require_any_permission("admin", "project:create")),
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
    if body.project_owner_id:
        owner_user = (
            db.query(User)
            .options(joinedload(User.role))
            .filter(User.id == body.project_owner_id, User.tenant_id == tenant_id, User.is_active.is_(True))
            .first()
        )
        if not owner_user:
            raise HTTPException(status_code=400, detail="Project owner not found in this workspace")
        ensure_user_has_any_job_permission(
            owner_user,
            ("admin", "project:create", "project:manage", "project:update"),
            "own or manage projects",
        )
    if body.start_date and body.end_date and body.end_date < body.start_date:
        raise HTTPException(status_code=400, detail="end_date cannot be earlier than start_date")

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

    AuditService.log(
        db,
        action="project.created",
        scope="tenant",
        category="workspace",
        user=current_user,
        tenant_id=tenant_id,
        severity="info",
        entity_type="project",
        entity_id=new_project.id,
        entity_name=new_project.name,
        summary=f"Created project '{new_project.name}' ({new_project.project_key})",
        new_values={"name": new_project.name, "project_key": new_project.project_key},
        status_code=201,
        commit=True,
    )

    return _build_project_response(db, new_project)


@router.get("/{project_id}", response_model=ProjectResponse)
def get_project(
    project_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*PROJECT_READ_PERMISSIONS)),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    ensure_project_access(db, current_user, tenant_id, p.id)
    return _build_project_response(db, p)


@router.patch("/{project_id}", response_model=ProjectResponse)
def update_project(
    project_id: UUID,
    body: ProjectUpdate,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "project:update", "project:manage")),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    ensure_project_access(db, current_user, tenant_id, p.id)

    if body.name is not None:
        cleaned_name = body.name.strip()
        if not cleaned_name:
            raise HTTPException(status_code=400, detail="Project name cannot be empty")
        p.name = cleaned_name
        p.project_name = cleaned_name
    if body.project_name is not None:
        cleaned_project_name = body.project_name.strip()
        if not cleaned_project_name:
            raise HTTPException(status_code=400, detail="Project name cannot be empty")
        p.project_name = cleaned_project_name
        p.name = cleaned_project_name

    if "project_code" in body.model_fields_set:
        cleaned_code = body.project_code.strip().upper() if body.project_code else ""
        if cleaned_code:
            duplicate_code = db.query(Project).filter(
                Project.tenant_id == tenant_id,
                Project.id != p.id,
                func.upper(Project.project_code) == cleaned_code,
            ).first()
            if duplicate_code:
                raise HTTPException(status_code=400, detail="Project code already exists in this tenant")
            p.project_code = cleaned_code
        else:
            p.project_code = None

    if "description" in body.model_fields_set:
        p.description = body.description.strip() if body.description and body.description.strip() else None

    if "methodology_id" in body.model_fields_set:
        if body.methodology_id is not None:
            _validate_master_option(db, ProjectMethodology, body.methodology_id, "Project methodology", tenant_id)
        p.methodology_id = body.methodology_id

    if "project_type_id" in body.model_fields_set:
        if body.project_type_id is not None:
            _validate_master_option(db, ProjectType, body.project_type_id, "Project type", tenant_id)
        p.project_type_id = body.project_type_id

    if "status_id" in body.model_fields_set:
        if body.status_id is not None:
            _validate_master_option(db, ProjectStatus, body.status_id, "Project status", tenant_id)
        p.status_id = body.status_id

    if "priority_id" in body.model_fields_set:
        if body.priority_id is not None:
            _validate_master_option(db, ProjectPriority, body.priority_id, "Project priority", tenant_id)
        p.priority_id = body.priority_id

    if "project_owner_id" in body.model_fields_set:
        if body.project_owner_id is not None:
            owner = (
                db.query(User)
                .options(joinedload(User.role))
                .filter(
                    User.id == body.project_owner_id,
                    User.tenant_id == tenant_id,
                    User.is_active.is_(True),
                )
                .first()
            )
            if not owner:
                raise HTTPException(status_code=404, detail="Project owner not found in this tenant")
            ensure_user_has_any_job_permission(
                owner,
                ("admin", "project:create", "project:manage", "project:update"),
                "own or manage projects",
            )
        p.project_owner_id = body.project_owner_id

    if "start_date" in body.model_fields_set:
        p.start_date = body.start_date
    if "end_date" in body.model_fields_set:
        p.end_date = body.end_date
    if p.start_date and p.end_date and p.end_date < p.start_date:
        raise HTTPException(status_code=400, detail="End date cannot be earlier than start date")

    if "budget" in body.model_fields_set:
        p.budget = body.budget
    if "billing_type" in body.model_fields_set:
        p.billing_type = body.billing_type.strip() if body.billing_type and body.billing_type.strip() else None
    if "health_status" in body.model_fields_set:
        p.health_status = body.health_status.strip() if body.health_status and body.health_status.strip() else None

    if body.is_active is not None:
        p.is_active = body.is_active
    elif body.status is not None:
        p.is_active = body.status == "active"
    if "settings" in body.model_fields_set and body.settings is not None:
        p.settings = body.settings

    if body.team_member_ids is not None or "project_owner_id" in body.model_fields_set:
        existing_members = db.query(ProjectMember).filter(ProjectMember.project_id == p.id).all()
        existing_by_uid = {pm.user_id: pm for pm in existing_members}

        if body.team_member_ids is not None:
            desired_uids = set(body.team_member_ids)
        else:
            desired_uids = {pm.user_id for pm in existing_members if pm.is_active}

        if p.project_owner_id:
            desired_uids.add(p.project_owner_id)

        if body.team_member_ids is not None:
            for pm in existing_members:
                if pm.user_id not in desired_uids:
                    db.delete(pm)

        for uid in desired_uids:
            role_label = "Project Owner" if uid == p.project_owner_id else "Member"
            existing_pm = existing_by_uid.get(uid)
            if existing_pm:
                existing_pm.is_active = True
                existing_pm.project_role = role_label
            else:
                u = db.query(User).filter(
                    User.id == uid,
                    User.tenant_id == tenant_id,
                    User.is_active.is_(True),
                ).first()
                if u:
                    db.add(
                        ProjectMember(
                            tenant_id=tenant_id,
                            project_id=p.id,
                            user_id=uid,
                            role_id=u.role_id,
                            project_role=role_label,
                            is_active=True,
                        )
                    )

    if body.team_ids is not None:
        db.query(ProjectTeam).filter(ProjectTeam.project_id == p.id).delete()
        for tid in dict.fromkeys(body.team_ids):
            team = db.query(Team).filter(Team.id == tid, Team.tenant_id == tenant_id).first()
            if team:
                db.add(
                    ProjectTeam(
                        tenant_id=tenant_id,
                        project_id=p.id,
                        team_id=tid,
                    )
                )

    db.commit()
    db.expire(p)
    AuditService.log(
        db,
        action="project.updated",
        scope="tenant",
        category="workspace",
        user=current_user,
        tenant_id=tenant_id,
        severity="info",
        entity_type="project",
        entity_id=p.id,
        entity_name=p.name,
        summary=f"Updated project '{p.name}'",
        new_values=body.model_dump(exclude_unset=True, mode="json"),
        status_code=200,
        commit=True,
    )
    return _build_project_response(db, p)


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(
    project_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "project:delete")),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    ensure_project_access(db, current_user, tenant_id, p.id)

    active_issues = (
        db.query(Issue)
        .filter(Issue.project_id == project_id, Issue.tenant_id == tenant_id, Issue.is_deleted.is_(False))
        .count()
    )
    active_suites = (
        db.query(TestSuite)
        .filter(TestSuite.project_id == project_id, TestSuite.tenant_id == tenant_id, TestSuite.is_deleted.is_(False))
        .count()
    )
    active_cases = (
        db.query(TestCase)
        .filter(TestCase.project_id == project_id, TestCase.tenant_id == tenant_id, TestCase.is_deleted.is_(False))
        .count()
    )
    active_runs = (
        db.query(TestRun)
        .filter(TestRun.project_id == project_id, TestRun.tenant_id == tenant_id, TestRun.is_deleted.is_(False))
        .count()
    )
    linked_logs = (
        db.query(TimeLog)
        .filter(TimeLog.project_id == project_id, TimeLog.tenant_id == tenant_id)
        .count()
    )

    blockers = []
    if active_issues:
        blockers.append(f"{active_issues} issue(s)")
    if active_suites:
        blockers.append(f"{active_suites} test suite(s)")
    if active_cases:
        blockers.append(f"{active_cases} test case(s)")
    if active_runs:
        blockers.append(f"{active_runs} test run(s)")
    if linked_logs:
        blockers.append(f"{linked_logs} time log(s)")

    if blockers:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot delete project '{p.name}': it still contains {', '.join(blockers)}.",
        )

    # Clean up soft-deleted QA/issue rows (in FK-safe order) and project planning entities
    db.query(TestExecutionResult).filter(
        TestExecutionResult.project_id == project_id, TestExecutionResult.tenant_id == tenant_id
    ).delete(synchronize_session=False)
    db.query(TestRun).filter(TestRun.project_id == project_id, TestRun.tenant_id == tenant_id).delete(
        synchronize_session=False
    )
    db.query(TestCase).filter(TestCase.project_id == project_id, TestCase.tenant_id == tenant_id).delete(
        synchronize_session=False
    )
    db.query(TestSuite).filter(TestSuite.project_id == project_id, TestSuite.tenant_id == tenant_id).delete(
        synchronize_session=False
    )
    db.query(Issue).filter(Issue.project_id == project_id, Issue.tenant_id == tenant_id).delete(
        synchronize_session=False
    )
    db.query(ProjectModule).filter(ProjectModule.project_id == project_id).delete(synchronize_session=False)
    db.query(Sprint).filter(Sprint.project_id == project_id).delete(synchronize_session=False)
    db.query(Milestone).filter(Milestone.project_id == project_id).delete(synchronize_session=False)
    db.query(ProjectTeam).filter(ProjectTeam.project_id == project_id).delete(synchronize_session=False)
    db.query(ProjectMember).filter(ProjectMember.project_id == project_id).delete(synchronize_session=False)

    project_name = p.name
    db.delete(p)
    db.commit()
    AuditService.log(
        db,
        action="project.deleted",
        scope="tenant",
        category="workspace",
        user=current_user,
        tenant_id=tenant_id,
        severity="warning",
        entity_type="project",
        entity_id=project_id,
        entity_name=project_name,
        summary=f"Deleted project '{project_name}'",
        status_code=204,
        commit=True,
    )
    return None


# ============================================================================
# Project Teams Sub-endpoints
# ============================================================================

@router.get("/{project_id}/teams", response_model=List[ProjectTeamItem])
def list_project_teams(
    project_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*PROJECT_READ_PERMISSIONS)),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    ensure_project_access(db, current_user, tenant_id, p.id)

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
    current_user: User = Depends(require_any_permission("admin", "project:update", "project:manage")),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    ensure_project_access(db, current_user, tenant_id, p.id)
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
    current_user: User = Depends(require_any_permission("admin", "project:update", "project:manage")),
):
    ensure_project_access(db, current_user, tenant_id, project_id)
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
    modules_count = (
        db.query(func.count(ProjectModule.id))
        .filter(ProjectModule.sprint_id == s.id)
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
        modules_count=modules_count,
        created_at=s.created_at,
    )


@router.get("/{project_id}/sprints", response_model=List[SprintResponse])
def list_sprints(
    project_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*PROJECT_LOOKUP_PERMISSIONS)),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    ensure_project_access(db, current_user, tenant_id, p.id)

    sprints = db.query(Sprint).filter(Sprint.project_id == project_id).order_by(Sprint.start_date.desc()).all()
    return [_build_sprint_response(db, s) for s in sprints]


@router.post("/{project_id}/sprints", response_model=SprintResponse, status_code=status.HTTP_201_CREATED)
def create_sprint(
    project_id: UUID,
    body: SprintCreate,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "project:manage", "project:update")),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    ensure_project_access(db, current_user, tenant_id, p.id)

    if _project_methodology_kind(p) != "agile":
        raise HTTPException(status_code=400, detail="Sprints are only available for Agile projects")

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
    current_user: User = Depends(require_any_permission(*PROJECT_LOOKUP_PERMISSIONS)),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    ensure_project_access(db, current_user, tenant_id, p.id)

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
    current_user: User = Depends(require_any_permission("admin", "project:manage", "project:update")),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    ensure_project_access(db, current_user, tenant_id, p.id)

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
    current_user: User = Depends(require_any_permission("admin", "project:manage", "project:update")),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    ensure_project_access(db, current_user, tenant_id, p.id)

    sprint = db.query(Sprint).filter(Sprint.id == sprint_id, Sprint.project_id == project_id).first()
    if not sprint:
        raise HTTPException(status_code=404, detail="Sprint not found")

    # Clear deferred references on test_runs, test_cases, test_suites, and issues
    db.execute(text("UPDATE issues SET sprint_id = NULL WHERE sprint_id = :s"), {"s": str(sprint_id)})
    db.execute(
        text(
            "UPDATE issues SET project_module_id = NULL "
            "WHERE project_module_id IN (SELECT id FROM project_modules WHERE sprint_id = :s)"
        ),
        {"s": str(sprint_id)},
    )
    db.execute(
        text(
            "UPDATE test_runs SET project_module_id = NULL "
            "WHERE project_module_id IN (SELECT id FROM project_modules WHERE sprint_id = :s)"
        ),
        {"s": str(sprint_id)},
    )
    db.execute(text("UPDATE test_runs SET sprint_id = NULL WHERE sprint_id = :s"), {"s": str(sprint_id)})
    db.execute(
        text(
            "UPDATE test_cases SET project_module_id = NULL "
            "WHERE project_module_id IN (SELECT id FROM project_modules WHERE sprint_id = :s)"
        ),
        {"s": str(sprint_id)},
    )
    db.execute(text("UPDATE test_cases SET sprint_id = NULL WHERE sprint_id = :s"), {"s": str(sprint_id)})
    db.execute(
        text(
            "UPDATE test_suites SET project_module_id = NULL "
            "WHERE project_module_id IN (SELECT id FROM project_modules WHERE sprint_id = :s)"
        ),
        {"s": str(sprint_id)},
    )
    db.delete(sprint)
    db.commit()
    return None


# ============================================================================
# Milestones Sub-endpoints
# ============================================================================

def _build_milestone_response(db: Session, m: Milestone) -> MilestoneResponse:
    status_name = m.status_obj.name if m.status_obj else None
    creator_name = None
    if m.creator:
        full_name = f"{m.creator.first_name or ''} {m.creator.last_name or ''}".strip()
        creator_name = full_name or m.creator.email
    issues_count = (
        db.query(func.count(Issue.id))
        .filter(Issue.milestone_id == m.id, Issue.is_deleted.is_(False))
        .scalar()
        or 0
    )
    modules_count = (
        db.query(func.count(ProjectModule.id))
        .filter(ProjectModule.milestone_id == m.id)
        .scalar()
        or 0
    )
    return MilestoneResponse(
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
        created_by_name=creator_name,
        issues_count=issues_count,
        modules_count=modules_count,
        created_at=m.created_at,
    )


@router.get("/{project_id}/milestones", response_model=List[MilestoneResponse])
def list_milestones(
    project_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*PROJECT_LOOKUP_PERMISSIONS)),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    ensure_project_access(db, current_user, tenant_id, p.id)

    milestones = db.query(Milestone).filter(Milestone.project_id == project_id).order_by(Milestone.planned_start_date.asc()).all()
    return [_build_milestone_response(db, m) for m in milestones]


@router.post("/{project_id}/milestones", response_model=MilestoneResponse, status_code=status.HTTP_201_CREATED)
def create_milestone(
    project_id: UUID,
    body: MilestoneCreate,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "project:manage", "project:update")),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    ensure_project_access(db, current_user, tenant_id, p.id)

    if _project_methodology_kind(p) != "waterfall":
        raise HTTPException(status_code=400, detail="Milestones are only available for Waterfall projects")

    if body.planned_end_date < body.planned_start_date:
        raise HTTPException(status_code=400, detail="Planned end date cannot be earlier than planned start date")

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
    return _build_milestone_response(db, milestone)


# ============================================================================
# Project Modules Sub-endpoints
# ============================================================================

def _build_module_response(m: ProjectModule) -> ProjectModuleResponse:
    status_name = m.status_obj.name if m.status_obj else None
    lead_name = f"{m.lead.first_name or ''} {m.lead.last_name or ''}".strip() if m.lead else None
    sprint_name = m.sprint.sprint_name if m.sprint else None
    milestone_name = m.milestone.milestone_name if m.milestone else None
    return ProjectModuleResponse(
        id=m.id,
        project_id=m.project_id,
        sprint_id=m.sprint_id,
        sprint_name=sprint_name,
        milestone_id=m.milestone_id,
        milestone_name=milestone_name,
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


@router.get("/{project_id}/modules", response_model=List[ProjectModuleResponse])
def list_project_modules(
    project_id: UUID,
    sprint_id: Optional[UUID] = Query(None),
    milestone_id: Optional[UUID] = Query(None),
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission(*PROJECT_LOOKUP_PERMISSIONS)),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    ensure_project_access(db, current_user, tenant_id, p.id)

    q = db.query(ProjectModule).filter(ProjectModule.project_id == project_id)
    if sprint_id is not None:
        q = q.filter(ProjectModule.sprint_id == sprint_id)
    if milestone_id is not None:
        q = q.filter(ProjectModule.milestone_id == milestone_id)

    modules = q.order_by(ProjectModule.module_name.asc()).all()
    return [_build_module_response(m) for m in modules]


@router.post("/{project_id}/modules", response_model=ProjectModuleResponse, status_code=status.HTTP_201_CREATED)
def create_project_module(
    project_id: UUID,
    body: ProjectModuleCreate,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "project:manage", "project:update")),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    ensure_project_access(db, current_user, tenant_id, p.id)

    cleaned_name = body.module_name.strip()
    if not cleaned_name:
        raise HTTPException(status_code=400, detail="Module name cannot be empty")

    kind = _project_methodology_kind(p)
    if kind == "agile":
        if body.milestone_id is not None:
            raise HTTPException(
                status_code=400,
                detail="Agile project modules must belong to a Sprint, not a Milestone",
            )
        if body.sprint_id is None:
            raise HTTPException(
                status_code=400,
                detail="Sprint is required when creating a module in an Agile project",
            )
        sprint_obj = db.query(Sprint).filter(Sprint.id == body.sprint_id, Sprint.project_id == project_id).first()
        if not sprint_obj:
            raise HTTPException(status_code=404, detail="Sprint not found in this project")
    else:
        if body.sprint_id is not None:
            raise HTTPException(
                status_code=400,
                detail="Waterfall project modules must belong to a Milestone, not a Sprint",
            )
        if body.milestone_id is None:
            raise HTTPException(
                status_code=400,
                detail="Milestone is required when creating a module in a Waterfall project",
            )
        milestone_obj = db.query(Milestone).filter(Milestone.id == body.milestone_id, Milestone.project_id == project_id).first()
        if not milestone_obj:
            raise HTTPException(status_code=404, detail="Milestone not found in this project")

    if body.module_lead_id is not None:
        lead = db.query(User).filter(User.id == body.module_lead_id, User.tenant_id == tenant_id).first()
        if not lead:
            raise HTTPException(status_code=400, detail="Module lead user not found in this tenant")

    status_id = _resolve_project_status_id(db, body.status_id, "In progress", tenant_id=tenant_id)
    module = ProjectModule(
        project_id=project_id,
        sprint_id=body.sprint_id,
        milestone_id=body.milestone_id,
        module_code=body.module_code.strip() if body.module_code and body.module_code.strip() else None,
        module_name=cleaned_name,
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
    return _build_module_response(module)


@router.patch("/{project_id}/modules/{module_id}", response_model=ProjectModuleResponse)
def update_project_module(
    project_id: UUID,
    module_id: UUID,
    body: ProjectModuleUpdate,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "project:manage", "project:update")),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    ensure_project_access(db, current_user, tenant_id, p.id)

    module = db.query(ProjectModule).filter(
        ProjectModule.id == module_id,
        ProjectModule.project_id == project_id,
    ).first()
    if not module:
        raise HTTPException(status_code=404, detail="Module not found")

    if body.module_name is not None:
        cleaned_name = body.module_name.strip()
        if not cleaned_name:
            raise HTTPException(status_code=400, detail="Module name cannot be empty")
        module.module_name = cleaned_name
    if "module_code" in body.model_fields_set:
        module.module_code = body.module_code.strip() if body.module_code and body.module_code.strip() else None
    if "description" in body.model_fields_set:
        module.description = body.description.strip() if body.description and body.description.strip() else None
    if body.status_id is not None:
        module.status_id = _resolve_project_status_id(db, body.status_id, tenant_id=tenant_id)
    if "module_lead_id" in body.model_fields_set:
        if body.module_lead_id is not None:
            lead = db.query(User).filter(User.id == body.module_lead_id, User.tenant_id == tenant_id).first()
            if not lead:
                raise HTTPException(status_code=400, detail="Module lead user not found in this tenant")
        module.module_lead_id = body.module_lead_id
    if "start_date" in body.model_fields_set:
        module.start_date = body.start_date
    if "end_date" in body.model_fields_set:
        module.end_date = body.end_date

    db.commit()
    db.expire(module)
    return _build_module_response(module)


@router.delete("/{project_id}/modules/{module_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project_module(
    project_id: UUID,
    module_id: UUID,
    db: Session = Depends(get_db),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_any_permission("admin", "project:manage", "project:update")),
):
    p = db.query(Project).filter(Project.id == project_id, Project.tenant_id == tenant_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Project not found")
    ensure_project_access(db, current_user, tenant_id, p.id)

    module = db.query(ProjectModule).filter(
        ProjectModule.id == module_id,
        ProjectModule.project_id == project_id,
    ).first()
    if not module:
        raise HTTPException(status_code=404, detail="Module not found")

    db.execute(text("UPDATE issues SET project_module_id = NULL WHERE project_module_id = :m"), {"m": str(module_id)})
    db.execute(text("UPDATE test_runs SET project_module_id = NULL WHERE project_module_id = :m"), {"m": str(module_id)})
    db.execute(text("UPDATE test_cases SET project_module_id = NULL WHERE project_module_id = :m"), {"m": str(module_id)})
    db.execute(text("UPDATE test_suites SET project_module_id = NULL WHERE project_module_id = :m"), {"m": str(module_id)})
    db.delete(module)
    db.commit()
    return None
