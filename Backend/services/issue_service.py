from typing import Optional, List, Tuple, Dict, Any
from uuid import UUID
from datetime import datetime, timezone
from fastapi import HTTPException, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from models.user import User
from models.issue import Issue, IssueComment, IssueHistory, IssueAssignee, IssueTeam
from models.project import Project, ProjectModule
from models.tenant import Tenant
from models.workflow import WorkflowTransition, WorkflowApproval
from schemas.issue import (
    IssueCreate,
    IssueUpdate,
    IssueTransitionRequest,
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
from services.workflow_service import WorkflowService
from services.master_data_service import (
    MasterDataService,
    FieldDefinitionService,
)


class IssueService:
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

        # 3. Assignee Validation
        if data.assignee_id:
            assignee = db.query(User).filter(User.id == data.assignee_id).first()
            if not assignee:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assignee user not found")
            if not assignee.is_platform_admin and assignee.tenant_id != tenant_id:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Assignee does not belong to this tenant")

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
    ) -> Issue:
        issue = IssueRepository.get_by_id(db, issue_id=issue_id, tenant_id=tenant_id)
        if not issue:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Issue {issue_id} not found")
        if issue.is_deleted and not include_deleted:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Issue has been deleted")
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
        )

    @staticmethod
    def update_issue(
        db: Session,
        issue_id: UUID,
        data: IssueUpdate,
        current_user: User,
        tenant_id: UUID,
    ) -> Issue:
        issue = IssueService.get_issue_by_id(db, issue_id, tenant_id=tenant_id)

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
            for uid in deduped_ids:
                u = db.query(User).filter(User.id == uid).first()
                if not u:
                    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assignee user not found")
                if not u.is_platform_admin and u.tenant_id != tenant_id:
                    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Assignee does not belong to this tenant")
                u_name = f"{u.first_name or ''} {u.last_name or ''}".strip() or u.email
                validated_assignee_names.append(u_name)

        if "assignee_id" in update_dict and update_dict["assignee_id"] != issue.assignee_id:
            new_assignee_name = "Unassigned"
            if update_dict["assignee_id"]:
                a = db.query(User).filter(User.id == update_dict["assignee_id"]).first()
                if not a:
                    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assignee user not found")
                if not a.is_platform_admin and a.tenant_id != tenant_id:
                    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Assignee does not belong to this tenant")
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
        issue = IssueService.get_issue_by_id(db, issue_id, tenant_id=tenant_id)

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
        if trans.allowed_roles:
            user_role = current_user.role
            role_name = user_role.role_name if user_role else ""
            role_id_str = str(user_role.id) if user_role else ""
            is_authorized = (
                current_user.is_platform_admin or
                (user_role and user_role.permissions and user_role.permissions.get("admin") is True) or
                role_name in trans.allowed_roles or
                role_id_str in trans.allowed_roles
            )
            if not is_authorized:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Your role is not authorized to execute this transition"
                )

        # 4. Check approval requirement
        if trans.requires_approval:
            # Check latest batch for this transition and issue
            batches = db.query(WorkflowApproval).filter(
                WorkflowApproval.issue_id == issue.id,
                WorkflowApproval.transition_id == trans.id,
            ).order_by(WorkflowApproval.created_at.desc()).all()

            if not batches:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="This transition requires approval. Please submit for approval first."
                )

            latest_batch_id = batches[0].approval_batch_id
            batch_rows = WorkflowApprovalRepository.get_batch(db, latest_batch_id)

            has_pending = any(r.approval_status == "PENDING" for r in batch_rows)
            has_rejection = any(r.approval_status == "REJECTED" for r in batch_rows)

            if has_pending or has_rejection:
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

        return issue

    @staticmethod
    def soft_delete_issue(
        db: Session,
        issue_id: UUID,
        current_user: User,
        tenant_id: UUID,
    ) -> None:
        issue = IssueService.get_issue_by_id(db, issue_id, tenant_id=tenant_id)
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
        IssueService.get_issue_by_id(db, issue_id, tenant_id=tenant_id)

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
    ) -> List[IssueComment]:
        # Verify issue exists
        IssueService.get_issue_by_id(db, issue_id, tenant_id=tenant_id)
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

        # Authorization: Author or admin
        is_author = comment.user_id == current_user.id
        is_admin = current_user.is_platform_admin or (
            current_user.role and current_user.role.permissions and current_user.role.permissions.get("admin") is True
        )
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

        is_author = comment.user_id == current_user.id
        is_admin = current_user.is_platform_admin or (
            current_user.role and current_user.role.permissions and current_user.role.permissions.get("admin") is True
        )
        if not (is_author or is_admin):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only delete your own comments")

        IssueCommentRepository.soft_delete(db, comment)


class IssueHistoryService:
    @staticmethod
    def list_history(
        db: Session,
        issue_id: UUID,
        tenant_id: UUID,
    ) -> List[IssueHistory]:
        IssueService.get_issue_by_id(db, issue_id, tenant_id=tenant_id, include_deleted=True)
        return IssueHistoryRepository.list_by_issue(db, issue_id, tenant_id)
