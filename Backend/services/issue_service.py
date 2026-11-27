from typing import Optional, List, Tuple, Dict, Any
from uuid import UUID, uuid4
from datetime import datetime, timezone
from fastapi import HTTPException, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from models.user import User
from models.role import Role
from models.approval_config import ApprovalConfig
from models.issue import Issue, IssueComment, IssueHistory, IssueAssignee, IssueTeam
from models.project import Project, ProjectModule
from models.tenant import Tenant
from models.workflow import WorkflowTransition, WorkflowApproval
from schemas.issue import (
    IssueCreate,
    IssueUpdate,
    IssueTransitionRequest,
    IssueApprovalRequestCreate,
    IssueCommentCreate,
    IssueCommentUpdate,
)
from repositories.issue_repository import (
    IssueRepository,
    IssueCommentRepository,
    IssueHistoryRepository,
)
from repositories.workflow_repository import (
    WorkflowStateRepository,
    WorkflowTransitionRepository,
    WorkflowApprovalRepository,
)
from core.access_scope import (
    ensure_project_access,
    ensure_issue_access,
    is_workspace_admin,
    ensure_user_assigned_to_project,
    ensure_team_assigned_to_project,
)
from services.workflow_service import (
    WorkflowService,
    WorkflowApprovalService,
    WorkflowTransitionService,
    ensure_state_rule,
    is_user_allowed_for_transition,
)
from services.master_data_service import (
    MasterDataService,
    FieldDefinitionService,
)


def _find_matching_approval_config(
    db: Session,
    tenant_id: UUID,
    entity_type: str,
    trans: WorkflowTransition,
    from_state,
    to_state,
) -> Optional[ApprovalConfig]:
    configs = (
        db.query(ApprovalConfig)
        .filter(
            ApprovalConfig.tenant_id == tenant_id,
            ApprovalConfig.entity_type == entity_type,
            ApprovalConfig.is_active.is_(True),
        )
        .all()
    )
    if not configs:
        return None

    trans_name_lower = (trans.name or "").strip().lower()
    trans_name_snake = trans_name_lower.replace(" ", "_")

    # 1. Exact transition name match takes top precedence
    for cfg in configs:
        ev = (cfg.event_name or "").strip().lower()
        if ev in (trans_name_lower, trans_name_snake):
            return cfg

    # 2. Semantic lifecycle event match
    semantic_events = set()
    if to_state and to_state.state_category == "CLOSED":
        semantic_events.add("close")
    if to_state and to_state.state_category == "RESOLVED":
        semantic_events.add("resolve")
    if from_state and from_state.state_category == "CLOSED":
        semantic_events.add("reopen")
    if "critical" in trans_name_lower:
        semantic_events.add("mark_critical")

    for cfg in configs:
        ev = (cfg.event_name or "").strip().lower()
        if ev in semantic_events:
            return cfg

    return None


def _resolve_config_steps(cfg: ApprovalConfig, db: Session) -> List[Dict[str, Any]]:
    raw_steps = list(cfg.approval_steps or [])
    if not raw_steps and cfg.approver_role_ids:
        raw_steps = [
            {
                "step_order": 1,
                "approver_type": "ROLE",
                "rule_type": "ALL" if cfg.require_all else "ANY",
                "approver_role_ids": list(cfg.approver_role_ids),
                "approver_user_ids": [],
            }
        ]

    all_role_uuids: List[UUID] = []
    all_user_uuids: List[UUID] = []
    for st in raw_steps:
        for rid in (st.get("approver_role_ids") or []):
            try:
                all_role_uuids.append(UUID(str(rid)))
            except (ValueError, TypeError):
                pass
        for uid in (st.get("approver_user_ids") or []):
            try:
                all_user_uuids.append(UUID(str(uid)))
            except (ValueError, TypeError):
                pass

    role_map: Dict[str, Role] = {}
    if all_role_uuids:
        for r in (
            db.query(Role)
            .filter(
                Role.id.in_(all_role_uuids),
                Role.tenant_id == cfg.tenant_id,
                Role.is_active.is_(True),
            )
            .all()
        ):
            role_map[str(r.id)] = r

    user_map: Dict[str, User] = {}
    if all_user_uuids:
        for u in (
            db.query(User)
            .filter(
                User.id.in_(all_user_uuids),
                User.tenant_id == cfg.tenant_id,
                User.is_active.is_(True),
            )
            .all()
        ):
            user_map[str(u.id)] = u

    resolved: List[Dict[str, Any]] = []
    for idx, st in enumerate(sorted(raw_steps, key=lambda x: int(x.get("step_order", 1))), start=1):
        role_objs = []
        for rid in (st.get("approver_role_ids") or []):
            r = role_map.get(str(rid))
            if r:
                role_objs.append(r)

        user_objs = []
        for uid in (st.get("approver_user_ids") or []):
            u = user_map.get(str(uid))
            if u:
                user_objs.append(u)

        explicit_type = str(st.get("approver_type") or "").upper()
        approver_type = explicit_type if explicit_type in ("ROLE", "USER") else (
            "USER" if (user_objs and not role_objs) else "ROLE"
        )

        if (approver_type == "USER" and user_objs) or (approver_type == "ROLE" and role_objs):
            resolved.append(
                {
                    "step_order": idx,
                    "approver_type": approver_type,
                    "rule_type": str(st.get("rule_type") or "ANY").upper(),
                    "role_ids": [r.id for r in role_objs] if approver_type == "ROLE" else [],
                    "role_names": [r.role_name for r in role_objs] if approver_type == "ROLE" else [],
                    "user_ids": [u.id for u in user_objs] if approver_type == "USER" else [],
                    "user_names": [
                        f"{u.first_name or ''} {u.last_name or ''}".strip() or u.email
                        for u in user_objs
                    ] if approver_type == "USER" else [],
                }
            )
    return resolved


class IssueService:
    @staticmethod
    def _ensure_issue_editable(db: Session, issue: Issue) -> None:
        state = WorkflowStateRepository.get_by_id(db, issue.current_state_id)
        if state:
            ensure_state_rule(
                state,
                "allow_edit",
                f"Items in '{state.name}' state cannot be edited.",
            )

    @staticmethod
    def create_issue(
        db: Session,
        data: IssueCreate,
        current_user: User,
        tenant_id: UUID,
    ) -> Issue:
        # 1. Verify project exists and belongs to this tenant
        proj_row = db.execute(
            text("SELECT id FROM projects WHERE id = :p AND tenant_id = :t"),
            {"p": data.project_id, "t": tenant_id}
        ).fetchone()
        if not proj_row:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Project {data.project_id} not found in this tenant"
            )
        ensure_project_access(db, current_user, tenant_id, data.project_id)

        # 2. Master Data Scope Validations
        def _validate_mdo(opt_id: UUID, expected_category: str, field_name: str):
            opt = MasterDataService.get_option_by_id(db, opt_id)
            if not opt:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"{field_name} option not found")
            if opt.category != expected_category:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Option is not of category {expected_category}")
            if opt.tenant_id is not None and opt.tenant_id != tenant_id:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Master data option belongs to another tenant")
            return opt

        issue_type = _validate_mdo(data.issue_type_id, "ISSUE_TYPE", "issue_type")
        priority = _validate_mdo(data.priority_id, "PRIORITY", "priority")

        # Validate Severity (mandatory if BUG)
        if data.issue_category.value == "BUG":
            if not data.severity_id:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="severity_id is mandatory for BUG")
            if not data.steps_to_reproduce:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="steps_to_reproduce is mandatory for BUG")
            severity = _validate_mdo(data.severity_id, "SEVERITY", "severity")
        elif data.severity_id:
            severity = _validate_mdo(data.severity_id, "SEVERITY", "severity")

        # 3. Assignee Validation (must belong to tenant & be assigned to this project)
        issue_job_perms = ("admin", "issue:read", "issue:update", "issue:transition", "issue:manage", "issue:create")
        if data.assignee_id:
            ensure_user_assigned_to_project(
                db, data.assignee_id, tenant_id, data.project_id,
                required_permissions=issue_job_perms, job_label="work on issues/bugs",
            )
        for uid in (data.assignee_ids or []):
            ensure_user_assigned_to_project(
                db, uid, tenant_id, data.project_id,
                required_permissions=issue_job_perms, job_label="work on issues/bugs",
            )
        for tid in (data.team_ids or []):
            ensure_team_assigned_to_project(db, tid, tenant_id, data.project_id)

        # 4. Parent Issue Validation
        if data.parent_issue_id:
            parent = IssueRepository.get_by_id(db, data.parent_issue_id, tenant_id=tenant_id)
            if not parent:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Parent issue not found")
            if parent.project_id != data.project_id:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Parent issue must belong to the same project")

        # 5. Dynamic Custom Field Validation
        if data.custom_field_values:
            FieldDefinitionService.validate_custom_field_values(
                db=db,
                entity_type=data.issue_category.value,
                tenant_id=tenant_id,
                project_id=data.project_id,
                values=data.custom_field_values,
            )

        # 5.5 Validate Module / Sprint / Milestone consistency
        if data.project_module_id:
            mod = db.query(ProjectModule).filter(
                ProjectModule.id == data.project_module_id,
                ProjectModule.project_id == data.project_id,
            ).first()
            if not mod:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Selected module does not belong to this project",
                )
            if mod.sprint_id and data.sprint_id and mod.sprint_id != data.sprint_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Selected module does not belong to the selected sprint",
                )
            if mod.milestone_id and data.milestone_id and mod.milestone_id != data.milestone_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Selected module does not belong to the selected milestone",
                )

        # 6. Workflow & State Resolution
        if data.workflow_id:
            wf = WorkflowService.get_workflow_by_id(db, data.workflow_id)
            if wf.tenant_id is not None and wf.tenant_id != tenant_id:
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Workflow does not belong to this workspace")
            if not wf.is_active:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Assigned workflow is inactive")
            if wf.entity_type != data.issue_category.value:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Workflow is for '{wf.entity_type}', but issue is '{data.issue_category.value}'"
                )
        else:
            wf = WorkflowService.resolve_workflow(
                db=db,
                entity_type=data.issue_category.value,
                tenant_id=tenant_id,
                project_id=data.project_id,
            )

        # Determine Initial State
        if data.current_state_id:
            state = WorkflowStateRepository.get_by_id(db, data.current_state_id)
            if not state or state.workflow_id != wf.id:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current state does not belong to workflow")
        else:
            init_state = WorkflowStateRepository.get_initial_state(db, wf.id)
            if not init_state:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Workflow has no initial state")
            state = init_state

        # 7. Atomic Monotonic Number & Key Allocation
        next_num, issue_key = IssueRepository.allocate_next_number_and_key(
            db=db,
            tenant_id=tenant_id,
            project_id=data.project_id
        )

        assignee_ids = list(data.assignee_ids or [])
        if data.assignee_id and data.assignee_id not in assignee_ids:
            assignee_ids.append(data.assignee_id)
        primary_assignee = data.assignee_id or (assignee_ids[0] if assignee_ids else None)

        # 8. Instantiate and Persist Issue
        issue = Issue(
            tenant_id=tenant_id,
            project_id=data.project_id,
            issue_category=data.issue_category.value,
            issue_key=issue_key,
            issue_number=next_num,
            title=data.title,
            description=data.description,
            issue_type_id=data.issue_type_id,
            priority_id=data.priority_id,
            severity_id=data.severity_id,
            workflow_id=wf.id,
            current_state_id=state.id,
            reporter_id=current_user.id,
            assignee_id=primary_assignee,
            sprint_id=data.sprint_id,
            milestone_id=data.milestone_id,
            project_module_id=data.project_module_id,
            parent_issue_id=data.parent_issue_id,
            estimated_hours=data.estimated_hours,
            actual_hours=data.actual_hours,
            custom_field_values=data.custom_field_values or {},
            steps_to_reproduce=data.steps_to_reproduce,
            expected_behavior=data.expected_behavior,
            actual_behavior=data.actual_behavior,
            environment=data.environment,
            regression_flag=data.regression_flag,
            is_deleted=False,
        )
        created_issue = IssueRepository.create(db, issue)

        # Persist multi-assignees and multi-teams
        for uid in assignee_ids:
            db.add(IssueAssignee(tenant_id=tenant_id, issue_id=created_issue.id, user_id=uid))
        for tid in (data.team_ids or []):
            db.add(IssueTeam(tenant_id=tenant_id, issue_id=created_issue.id, team_id=tid))
        if assignee_ids or data.team_ids:
            db.commit()
            db.refresh(created_issue)

        # 9. Record Initial History Entry
        IssueHistoryRepository.record_change(
            db=db,
            tenant_id=tenant_id,
            issue_id=created_issue.id,
            changed_by_user_id=current_user.id,
            field_name="status",
            old_value=None,
            new_value=state.name,
        )

        return created_issue

    @staticmethod
    def get_issue_by_id(
        db: Session,
        issue_id: UUID,
        tenant_id: UUID,
        include_deleted: bool = False,
        current_user: Optional[User] = None,
    ) -> Issue:
        issue = IssueRepository.get_by_id(db, issue_id=issue_id, tenant_id=tenant_id)
        if not issue:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Issue {issue_id} not found")
        if issue.is_deleted and not include_deleted:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue has been deleted")
        if current_user is not None:
            ensure_issue_access(db, current_user, tenant_id, issue)
        return issue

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
        return IssueRepository.list_issues(
            db=db,
            tenant_id=tenant_id,
            project_id=project_id,
            issue_category=issue_category,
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

    @staticmethod
    def update_issue(
        db: Session,
        issue_id: UUID,
        data: IssueUpdate,
        current_user: User,
        tenant_id: UUID,
    ) -> Issue:
        issue = IssueService.get_issue_by_id(db, issue_id, tenant_id=tenant_id, current_user=current_user)
        IssueService._ensure_issue_editable(db, issue)

        update_dict = data.model_dump(exclude_unset=True)
        if not update_dict:
            return issue

        # Validate Priority if changed
        if "priority_id" in update_dict and update_dict["priority_id"] != issue.priority_id:
            p = MasterDataService.get_option_by_id(db, update_dict["priority_id"])
            if not p:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Priority option not found")
            if p.category != "PRIORITY":
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Option is not of category PRIORITY")
            if p.tenant_id is not None and p.tenant_id != tenant_id:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Master data option belongs to another tenant")
            old_priority_label = issue.priority.display_name if issue.priority else (str(issue.priority_id) if issue.priority_id else None)
            IssueHistoryRepository.record_change(
                db=db,
                tenant_id=tenant_id,
                issue_id=issue.id,
                changed_by_user_id=current_user.id,
                field_name="priority_id",
                old_value=old_priority_label,
                new_value=p.display_name,
            )

        # Validate Severity if changed
        if "severity_id" in update_dict and update_dict["severity_id"] != issue.severity_id:
            new_severity_label: Optional[str] = None
            if update_dict["severity_id"]:
                s = MasterDataService.get_option_by_id(db, update_dict["severity_id"])
                if not s:
                    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Severity option not found")
                if s.category != "SEVERITY":
                    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Option is not of category SEVERITY")
                if s.tenant_id is not None and s.tenant_id != tenant_id:
                    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Master data option belongs to another tenant")
                new_severity_label = s.display_name
            elif issue.issue_category == "BUG":
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Severity is mandatory for BUG category")
            old_severity_label = issue.severity.display_name if issue.severity else None
            IssueHistoryRepository.record_change(
                db=db,
                tenant_id=tenant_id,
                issue_id=issue.id,
                changed_by_user_id=current_user.id,
                field_name="severity_id",
                old_value=old_severity_label,
                new_value=new_severity_label,
            )

        if issue.issue_category == "BUG" and "steps_to_reproduce" in update_dict:
            if not (update_dict["steps_to_reproduce"] or "").strip():
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Steps to reproduce is mandatory for BUG category",
                )

        # Validate Assignee changes (multi-assignee takes precedence to avoid duplicate history)
        assignee_ids_in_payload = "assignee_ids" in update_dict
        validated_assignee_names: List[str] = []
        if assignee_ids_in_payload:
            raw_ids = update_dict.get("assignee_ids") or []
            seen_ids = set()
            deduped_ids: List[UUID] = []
            for uid in raw_ids:
                if uid not in seen_ids:
                    seen_ids.add(uid)
                    deduped_ids.append(uid)
            update_dict["assignee_ids"] = deduped_ids
            issue_job_perms = ("admin", "issue:read", "issue:update", "issue:transition", "issue:manage", "issue:create")
            for uid in deduped_ids:
                u = ensure_user_assigned_to_project(
                    db, uid, tenant_id, issue.project_id,
                    required_permissions=issue_job_perms, job_label="work on issues/bugs",
                )
                u_name = f"{u.first_name or ''} {u.last_name or ''}".strip() or u.email
                validated_assignee_names.append(u_name)

        if "team_ids" in update_dict and update_dict["team_ids"]:
            for tid in update_dict["team_ids"]:
                ensure_team_assigned_to_project(db, tid, tenant_id, issue.project_id)

        if "assignee_id" in update_dict and update_dict["assignee_id"] != issue.assignee_id:
            new_assignee_name = "Unassigned"
            if update_dict["assignee_id"]:
                a = ensure_user_assigned_to_project(
                    db, update_dict["assignee_id"], tenant_id, issue.project_id,
                    required_permissions=issue_job_perms, job_label="work on issues/bugs",
                )
                new_assignee_name = f"{a.first_name or ''} {a.last_name or ''}".strip() or a.email
                new_assignee_name = f"{a.first_name or ''} {a.last_name or ''}".strip() or a.email
            if not assignee_ids_in_payload:
                IssueHistoryRepository.record_change(
                    db=db,
                    tenant_id=tenant_id,
                    issue_id=issue.id,
                    changed_by_user_id=current_user.id,
                    field_name="assignee",
                    old_value=issue.assignee_name or "Unassigned",
                    new_value=new_assignee_name,
                )

        # Validate Parent Issue if changed
        if "parent_issue_id" in update_dict and update_dict["parent_issue_id"] != issue.parent_issue_id:
            if update_dict["parent_issue_id"]:
                if update_dict["parent_issue_id"] == issue.id:
                    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Issue cannot be parent of itself")
                parent = IssueRepository.get_by_id(db, update_dict["parent_issue_id"], tenant_id=tenant_id)
                if not parent:
                    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Parent issue not found")
                if parent.project_id != issue.project_id:
                    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Parent issue must belong to same project")

        # Custom fields validation
        if "custom_field_values" in update_dict and update_dict["custom_field_values"] is not None:
            FieldDefinitionService.validate_custom_field_values(
                db=db,
                entity_type=issue.issue_category,
                tenant_id=tenant_id,
                project_id=issue.project_id,
                values=update_dict["custom_field_values"],
            )

        # Track history for text fields
        for field in ("title", "description", "environment", "steps_to_reproduce"):
            if field in update_dict and update_dict[field] != getattr(issue, field):
                IssueHistoryRepository.record_change(
                    db=db,
                    tenant_id=tenant_id,
                    issue_id=issue.id,
                    changed_by_user_id=current_user.id,
                    field_name=field,
                    old_value=getattr(issue, field),
                    new_value=update_dict[field],
                )

        # Handle multiple assignees
        if "assignee_ids" in update_dict:
            new_assignee_ids = update_dict.pop("assignee_ids") or []
            old_assignee_id_set = {a.user_id for a in (issue.assignees_list or [])}
            if not old_assignee_id_set and issue.assignee_id:
                old_assignee_id_set = {issue.assignee_id}
            old_assignee_names = [
                (f"{a.user.first_name or ''} {a.user.last_name or ''}".strip() or a.user.email)
                for a in (issue.assignees_list or [])
                if a.user
            ]
            if not old_assignee_names and issue.assignee_name:
                old_assignee_names = [issue.assignee_name]

            if old_assignee_id_set != set(new_assignee_ids):
                IssueHistoryRepository.record_change(
                    db=db,
                    tenant_id=tenant_id,
                    issue_id=issue.id,
                    changed_by_user_id=current_user.id,
                    field_name="assignee",
                    old_value=", ".join(old_assignee_names) if old_assignee_names else "Unassigned",
                    new_value=", ".join(validated_assignee_names) if validated_assignee_names else "Unassigned",
                )

            db.query(IssueAssignee).filter(IssueAssignee.issue_id == issue.id).delete()
            for uid in new_assignee_ids:
                db.add(IssueAssignee(tenant_id=tenant_id, issue_id=issue.id, user_id=uid))
            if new_assignee_ids and ("assignee_id" not in update_dict or not update_dict["assignee_id"]):
                issue.assignee_id = new_assignee_ids[0]
            elif not new_assignee_ids and ("assignee_id" not in update_dict or not update_dict["assignee_id"]):
                issue.assignee_id = None

        # Handle multiple teams
        if "team_ids" in update_dict:
            new_team_ids = update_dict.pop("team_ids") or []
            db.query(IssueTeam).filter(IssueTeam.issue_id == issue.id).delete()
            for tid in new_team_ids:
                db.add(IssueTeam(tenant_id=tenant_id, issue_id=issue.id, team_id=tid))

        return IssueRepository.update(db, issue, update_dict)

    @staticmethod
    def transition_issue(
        db: Session,
        issue_id: UUID,
        data: IssueTransitionRequest,
        current_user: User,
        tenant_id: UUID,
    ) -> Issue:
        issue = IssueService.get_issue_by_id(db, issue_id, tenant_id=tenant_id, current_user=current_user)

        # 1. Fetch transition
        trans = WorkflowTransitionRepository.get_by_id(db, data.transition_id)
        if not trans:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transition not found")

        # 2. Verify containment
        if trans.workflow_id != issue.workflow_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Transition does not belong to the issue's workflow"
            )
        if trans.from_state_id != issue.current_state_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Transition cannot be executed from the current issue state"
            )

        from_state = WorkflowStateRepository.get_by_id(db, issue.current_state_id)
        to_state = WorkflowStateRepository.get_by_id(db, trans.to_state_id)

        # Reopen timeline check: if moving from CLOSED state to any active state
        if from_state and from_state.state_category == "CLOSED":
            project = db.query(Project).filter(Project.id == issue.project_id).first()
            tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
            reopen_window_days = 7
            if project and project.settings and "reopen_grace_period_days" in project.settings:
                reopen_window_days = int(project.settings["reopen_grace_period_days"])
            elif tenant and tenant.settings and "reopen_grace_period_days" in tenant.settings:
                reopen_window_days = int(tenant.settings["reopen_grace_period_days"])

            if issue.closed_at:
                now_utc = datetime.now(timezone.utc)
                c_at = issue.closed_at
                if c_at.tzinfo is None:
                    c_at = c_at.replace(tzinfo=timezone.utc)
                days_since_close = (now_utc - c_at).total_seconds() / 86400.0
                if days_since_close > reopen_window_days:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=f"This issue was closed {int(days_since_close)} days ago and cannot be reopened. The tenant's reopen timeline is {reopen_window_days} days. Please create a new issue."
                    )
            # Reopening is allowed; clear closed_at
            issue.closed_at = None

        # 3. Check allowed roles
        if not is_user_allowed_for_transition(current_user, trans):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your role is not authorized to execute this transition",
            )

        # 4. Check approval requirement (workflow flag OR active ApprovalConfig rule)
        matching_cfg = _find_matching_approval_config(
            db=db,
            tenant_id=tenant_id,
            entity_type=issue.issue_category,
            trans=trans,
            from_state=from_state,
            to_state=to_state,
        )
        if trans.requires_approval or matching_cfg is not None:
            pending_row = (
                db.query(WorkflowApproval)
                .filter(
                    WorkflowApproval.issue_id == issue.id,
                    WorkflowApproval.transition_id == trans.id,
                    WorkflowApproval.approval_status == "PENDING",
                )
                .first()
            )
            if pending_row:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="This transition is already pending approval.",
                )

            batches = db.query(WorkflowApproval).filter(
                WorkflowApproval.issue_id == issue.id,
                WorkflowApproval.transition_id == trans.id,
            ).order_by(WorkflowApproval.created_at.desc()).all()

            if not batches:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="This transition requires approval. Please request approval first."
                )

            latest_batch_id = batches[0].approval_batch_id
            batch_rows = WorkflowApprovalRepository.get_batch(db, latest_batch_id)

            has_pending = any(r.approval_status == "PENDING" for r in batch_rows)
            has_rejection = any(r.approval_status == "REJECTED" for r in batch_rows)
            has_cancelled = any(r.approval_status == "CANCELLED" for r in batch_rows)

            last_state_change = (
                db.query(IssueHistory)
                .filter(
                    IssueHistory.issue_id == issue.id,
                    IssueHistory.field_name == "current_state_id",
                )
                .order_by(IssueHistory.created_at.desc())
                .first()
            )
            stale_batch = bool(
                last_state_change and batches[0].created_at < last_state_change.created_at
            )

            if has_pending or has_rejection or has_cancelled or stale_batch:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Approval process has not been completed successfully for this transition."
                )

        # 5. Check required fields
        if trans.required_fields:
            cf = issue.custom_field_values or {}
            extra = data.required_field_values or {}
            for req_key in trans.required_fields:
                val = extra.get(req_key, getattr(issue, req_key, cf.get(req_key)))
                if val is None or val == "":
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=f"Transition requires field '{req_key}' to be populated"
                    )

        # 5.5 Optional / prompted time log on transition (logged before entering terminal/closed state)
        if data.time_log is not None:
            from schemas.time_log import TimeLogCreate
            from services.time_log_service import TimeLogService

            TimeLogService.create_time_log(
                tenant_id=tenant_id,
                user_id=current_user.id,
                data=TimeLogCreate(
                    issue_id=issue.id,
                    hours=data.time_log.hours,
                    activity_type=data.time_log.activity_type or "Bug Fixing",
                    spent_date=data.time_log.spent_date,
                    description=data.time_log.description or f"Logged during transition: {trans.name}",
                ),
                db=db,
                current_user=current_user,
            )

        # 6. Apply transition
        issue.current_state_id = trans.to_state_id
        if to_state and to_state.state_category == "CLOSED":
            issue.closed_at = datetime.now(timezone.utc)

        if data.required_field_values:
            merged_cf = dict(issue.custom_field_values)
            merged_cf.update(data.required_field_values)
            issue.custom_field_values = merged_cf

        db.commit()
        db.refresh(issue)

        # 7. Record History
        IssueHistoryRepository.record_change(
            db=db,
            tenant_id=tenant_id,
            issue_id=issue.id,
            changed_by_user_id=current_user.id,
            field_name="current_state_id",
            old_value=from_state.name if from_state else None,
            new_value=to_state.name if to_state else None,
        )

        # 8. Record optional transition comment
        if data.comment and data.comment.strip():
            from_label = from_state.name if from_state else "Previous"
            to_label = to_state.name if to_state else "Next"
            comment = IssueComment(
                tenant_id=tenant_id,
                issue_id=issue.id,
                user_id=current_user.id,
                comment_body=f"[{trans.name}: {from_label} → {to_label}] {data.comment.strip()}",
                is_internal=False,
            )
            IssueCommentRepository.create(db, comment)
            db.refresh(issue)

        from core.cache import cache_invalidate_prefix

        cache_invalidate_prefix(f"cache:analytics:{tenant_id}:")
        cache_invalidate_prefix(f"cache:dashboard:{tenant_id}:")

        return issue

    @staticmethod
    def get_valid_transitions_for_issue(
        db: Session,
        issue_id: UUID,
        tenant_id: UUID,
        current_user: Optional[User] = None,
    ) -> List[Dict[str, Any]]:
        issue = IssueService.get_issue_by_id(db, issue_id, tenant_id=tenant_id, current_user=current_user)
        from_state = WorkflowStateRepository.get_by_id(db, issue.current_state_id)
        transitions = WorkflowTransitionService.get_valid_transitions(
            db=db,
            workflow_id=issue.workflow_id,
            from_state_id=issue.current_state_id,
        )
        pending_trans_ids = {
            row[0]
            for row in db.query(WorkflowApproval.transition_id)
            .filter(
                WorkflowApproval.issue_id == issue.id,
                WorkflowApproval.approval_status == "PENDING",
            )
            .all()
        }

        enriched: List[Dict[str, Any]] = []
        for tr in transitions:
            to_state = WorkflowStateRepository.get_by_id(db, tr.to_state_id)
            cfg = _find_matching_approval_config(
                db=db,
                tenant_id=tenant_id,
                entity_type=issue.issue_category,
                trans=tr,
                from_state=from_state,
                to_state=to_state,
            )
            steps_preview: List[Dict[str, Any]] = []
            if cfg:
                steps_preview = [
                    {
                        "step_order": st["step_order"],
                        "approver_type": st["approver_type"],
                        "rule_type": st["rule_type"],
                        "approver_roles": st["role_names"],
                        "approver_users": st["user_names"],
                    }
                    for st in _resolve_config_steps(cfg, db)
                ]
            enriched.append(
                {
                    "id": tr.id,
                    "workflow_id": tr.workflow_id,
                    "from_state_id": tr.from_state_id,
                    "to_state_id": tr.to_state_id,
                    "name": tr.name,
                    "allowed_roles": list(tr.allowed_roles or []),
                    "required_fields": list(tr.required_fields or []),
                    "requires_approval": bool(tr.requires_approval or cfg is not None),
                    "requires_time_log": bool(getattr(tr, "requires_time_log", False)),
                    "approval_rules": dict(tr.approval_rules or {}),
                    "approval_steps": steps_preview,
                    "has_pending_approval": tr.id in pending_trans_ids,
                    "is_allowed": is_user_allowed_for_transition(current_user, tr) if current_user else True,
                }
            )
        return enriched

    @staticmethod
    def request_transition_approval(
        db: Session,
        issue_id: UUID,
        data: IssueApprovalRequestCreate,
        current_user: User,
        tenant_id: UUID,
    ) -> List[Dict[str, Any]]:
        issue = IssueService.get_issue_by_id(db, issue_id, tenant_id=tenant_id, current_user=current_user)
        trans = WorkflowTransitionRepository.get_by_id(db, data.transition_id)
        if not trans:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transition not found")
        if trans.workflow_id != issue.workflow_id or trans.from_state_id != issue.current_state_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Transition is not valid for the current state of this issue",
            )
        if not is_user_allowed_for_transition(current_user, trans):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your role is not authorized to execute this transition",
            )

        from_state = WorkflowStateRepository.get_by_id(db, issue.current_state_id)
        to_state = WorkflowStateRepository.get_by_id(db, trans.to_state_id)
        cfg = _find_matching_approval_config(
            db=db,
            tenant_id=tenant_id,
            entity_type=issue.issue_category,
            trans=trans,
            from_state=from_state,
            to_state=to_state,
        )
        if not (trans.requires_approval or cfg is not None):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This transition does not require approval",
            )

        existing_pending = (
            db.query(WorkflowApproval)
            .filter(
                WorkflowApproval.issue_id == issue.id,
                WorkflowApproval.transition_id == trans.id,
                WorkflowApproval.approval_status == "PENDING",
            )
            .first()
        )
        if existing_pending:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An approval request is already pending for this transition",
            )

        steps: List[Dict[str, Any]] = []
        if cfg:
            steps = _resolve_config_steps(cfg, db)
        else:
            # Fallback to tenant Admin role when workflow flag is set without ApprovalConfig
            admin_role = (
                db.query(Role)
                .filter(Role.tenant_id == tenant_id, Role.is_active.is_(True))
                .all()
            )
            matched_admins = [
                r for r in admin_role if (r.permissions or {}).get("admin") is True
            ]
            if matched_admins:
                steps = [
                    {
                        "step_order": 1,
                        "approver_type": "ROLE",
                        "rule_type": "ANY",
                        "role_ids": [matched_admins[0].id],
                        "role_names": [matched_admins[0].role_name],
                        "user_ids": [],
                        "user_names": [],
                    }
                ]

        if not steps:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No approver roles or users are configured for this transition rule",
            )

        batch_id = uuid4()
        rows: List[WorkflowApproval] = []
        for st in steps:
            if st.get("approver_type") == "USER" or st.get("user_ids"):
                candidate_uids = list(st.get("user_ids") or [])
                if current_user.id in candidate_uids:
                    if st["rule_type"] == "ALL" or len(candidate_uids) <= 1:
                        raise HTTPException(
                            status_code=status.HTTP_400_BAD_REQUEST,
                            detail=(
                                f"Separation of duties: you cannot submit a request where you are "
                                f"a required approver for Step {st['step_order']}"
                            ),
                        )
                    candidate_uids = [uid for uid in candidate_uids if uid != current_user.id]

                for uid in candidate_uids:
                    rows.append(
                        WorkflowApproval(
                            tenant_id=tenant_id,
                            approval_batch_id=batch_id,
                            issue_id=issue.id,
                            test_run_id=None,
                            transition_id=trans.id,
                            step_order=st["step_order"],
                            rule_type=st["rule_type"],
                            approver_role_id=None,
                            approver_user_id=uid,
                            submitter_id=current_user.id,
                            approval_status="PENDING",
                        )
                    )
            else:
                for rid in st["role_ids"]:
                    rows.append(
                        WorkflowApproval(
                            tenant_id=tenant_id,
                            approval_batch_id=batch_id,
                            issue_id=issue.id,
                            test_run_id=None,
                            transition_id=trans.id,
                            step_order=st["step_order"],
                            rule_type=st["rule_type"],
                            approver_role_id=rid,
                            approver_user_id=None,
                            submitter_id=current_user.id,
                            approval_status="PENDING",
                        )
                    )

        if not rows:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No approver roles or users are configured for this transition rule",
            )

        WorkflowApprovalRepository.create_batch(db, rows)

        if data.comment and data.comment.strip():
            from_label = from_state.name if from_state else "Current"
            to_label = to_state.name if to_state else "Next"
            IssueCommentRepository.create(
                db,
                IssueComment(
                    tenant_id=tenant_id,
                    issue_id=issue.id,
                    user_id=current_user.id,
                    comment_body=f"[Approval Requested: {trans.name} ({from_label} → {to_label})] {data.comment.strip()}",
                    is_internal=False,
                ),
            )

        return WorkflowApprovalService.list_approvals(
            db=db,
            tenant_id=tenant_id,
            current_user=current_user,
            status_filter="ALL",
            issue_id=issue.id,
        )

    @staticmethod
    def soft_delete_issue(
        db: Session,
        issue_id: UUID,
        current_user: User,
        tenant_id: UUID,
    ) -> None:
        issue = IssueService.get_issue_by_id(db, issue_id, tenant_id=tenant_id, current_user=current_user)
        IssueRepository.soft_delete(db, issue)
        IssueHistoryRepository.record_change(
            db=db,
            tenant_id=tenant_id,
            issue_id=issue.id,
            changed_by_user_id=current_user.id,
            field_name="is_deleted",
            old_value="False",
            new_value="True",
        )


class IssueCommentService:
    @staticmethod
    def create_comment(
        db: Session,
        issue_id: UUID,
        data: IssueCommentCreate,
        current_user: User,
        tenant_id: UUID,
    ) -> IssueComment:
        # Verify issue exists
        IssueService.get_issue_by_id(db, issue_id, tenant_id=tenant_id, current_user=current_user)

        comment = IssueComment(
            tenant_id=tenant_id,
            issue_id=issue_id,
            user_id=current_user.id,
            comment_body=data.comment_body,
            is_internal=data.is_internal,
        )
        return IssueCommentRepository.create(db, comment)

    @staticmethod
    def list_comments(
        db: Session,
        issue_id: UUID,
        tenant_id: UUID,
        include_internal: bool = True,
        limit: int = 50,
        offset: int = 0,
        current_user: Optional[User] = None,
    ) -> List[IssueComment]:
        # Verify issue exists
        IssueService.get_issue_by_id(db, issue_id, tenant_id=tenant_id, current_user=current_user)
        return IssueCommentRepository.list_by_issue(
            db=db,
            issue_id=issue_id,
            tenant_id=tenant_id,
            include_internal=include_internal,
            limit=limit,
            offset=offset,
        )

    @staticmethod
    def update_comment(
        db: Session,
        comment_id: UUID,
        data: IssueCommentUpdate,
        current_user: User,
        tenant_id: UUID,
    ) -> IssueComment:
        comment = IssueCommentRepository.get_by_id(db, comment_id, tenant_id=tenant_id)
        if not comment or comment.is_deleted:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Comment not found")
        IssueService.get_issue_by_id(db, comment.issue_id, tenant_id=tenant_id, current_user=current_user)

        # Authorization: Author or admin
        is_author = comment.user_id == current_user.id
        is_admin = is_workspace_admin(current_user)
        if not (is_author or is_admin):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only edit your own comments")

        return IssueCommentRepository.update(db, comment, data.comment_body)

    @staticmethod
    def delete_comment(
        db: Session,
        comment_id: UUID,
        current_user: User,
        tenant_id: UUID,
    ) -> None:
        comment = IssueCommentRepository.get_by_id(db, comment_id, tenant_id=tenant_id)
        if not comment or comment.is_deleted:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Comment not found")
        IssueService.get_issue_by_id(db, comment.issue_id, tenant_id=tenant_id, current_user=current_user)

        is_author = comment.user_id == current_user.id
        is_admin = is_workspace_admin(current_user)
        if not (is_author or is_admin):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only delete your own comments")

        IssueCommentRepository.soft_delete(db, comment)


class IssueHistoryService:
    @staticmethod
    def list_history(
        db: Session,
        issue_id: UUID,
        tenant_id: UUID,
        current_user: Optional[User] = None,
    ) -> List[IssueHistory]:
        IssueService.get_issue_by_id(db, issue_id, tenant_id=tenant_id, include_deleted=True, current_user=current_user)
        return IssueHistoryRepository.list_by_issue(db, issue_id, tenant_id)
