from typing import List, Optional, Dict
from uuid import UUID
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import func, or_

from models.role import Role
from models.user import User
from core.cache import cache_delete, cache_get_json, cache_set_json
from core.dependencies import TENANT_ADMIN_ROLE_NAMES
from schemas.role import (
    PermissionGroup,
    PermissionItem,
    RoleCreate,
    RoleUpdate,
    RoleResponse,
)

SYSTEM_PERMISSION_GROUPS: List[PermissionGroup] = [
    PermissionGroup(
        category="Projects & Planning",
        description="Access and manage projects, agile sprints, waterfall milestones, and modules",
        permissions=[
            PermissionItem(key="project:read", label="View Projects", description="View projects, sprints, milestones, and modules"),
            PermissionItem(key="project:create", label="Create Projects", description="Create new projects"),
            PermissionItem(key="project:update", label="Edit Projects", description="Edit project details, settings, and team members"),
            PermissionItem(key="project:delete", label="Delete Projects", description="Delete projects"),
            PermissionItem(key="project:manage", label="Manage Sprints & Milestones", description="Create and modify sprints, milestones, and sub-modules"),
        ],
    ),
    PermissionGroup(
        category="Issues & Bugs",
        description="Defect tracking, task management, workflow transitions, and comments",
        permissions=[
            PermissionItem(key="issue:read", label="View Issues", description="View issues, bug details, history, and comments"),
            PermissionItem(key="issue:create", label="Create Issues & Bugs", description="Report new bugs and create work items"),
            PermissionItem(key="issue:update", label="Edit Issues", description="Update issue title, description, priority, and assignees"),
            PermissionItem(key="issue:transition", label="Transition Issue States", description="Advance issues across workflow lifecycle states"),
            PermissionItem(key="issue:comment", label="Add Comments", description="Post threaded comments and updates"),
            PermissionItem(key="issue:delete", label="Delete Issues", description="Soft-delete issues"),
            PermissionItem(key="issue:manage", label="Full Issue Management", description="Full administrative control over all issue records"),
        ],
    ),
    PermissionGroup(
        category="Test Specification",
        description="Test case authoring, test suites, preconditions, and test steps",
        permissions=[
            PermissionItem(key="test_case:read", label="View Test Cases", description="View test suites, test cases, and test steps"),
            PermissionItem(key="test_case:create", label="Create Test Cases", description="Author new test suites and test cases"),
            PermissionItem(key="test_case:update", label="Edit Test Cases", description="Update test cases, preconditions, and step sequences"),
            PermissionItem(key="test_case:delete", label="Delete Test Cases", description="Delete test cases and test suites"),
            PermissionItem(key="test_case:manage", label="Approve & Manage Tests", description="Review and approve test case specifications"),
        ],
    ),
    PermissionGroup(
        category="Test Execution",
        description="Test runs, test assignments, step execution, and pass/fail logging",
        permissions=[
            PermissionItem(key="test_runs:read", label="View Test Runs", description="View test execution cycles and test summaries"),
            PermissionItem(key="test_runs:create", label="Create Test Runs", description="Plan test runs and select test case suites"),
            PermissionItem(key="test_runs:execute", label="Execute Tests", description="Record test results, step passes/fails, and defects"),
            PermissionItem(key="test_runs:update", label="Edit Test Runs", description="Pause, resume, or edit test run configurations"),
            PermissionItem(key="test_runs:delete", label="Delete Test Runs", description="Delete test execution cycles"),
        ],
    ),
    PermissionGroup(
        category="Attachments & Artifacts",
        description="Upload and download screenshots, crash logs, and files",
        permissions=[
            PermissionItem(key="attachments:read", label="Download Attachments", description="Download and view file attachments"),
            PermissionItem(key="attachments:create", label="Upload Attachments", description="Upload files to issues and test executions"),
            PermissionItem(key="attachments:delete", label="Delete Attachments", description="Delete uploaded files"),
        ],
    ),
    PermissionGroup(
        category="Workflows & Customization",
        description="Configure workflows, custom master data, and notification rules",
        permissions=[
            PermissionItem(key="master_data:read", label="View Master Data", description="View master data categories and options"),
            PermissionItem(key="master_data:manage", label="Manage Master Data", description="Create and modify custom dropdown values and custom fields"),
            PermissionItem(key="workflow:read", label="View Workflows", description="Inspect workflow states and transitions"),
            PermissionItem(key="workflow:manage", label="Manage Workflows", description="Design custom workflows, transitions, and approval rules"),
            PermissionItem(key="notification_rules:read", label="View Notification Rules", description="View notification preferences"),
            PermissionItem(key="notification_rules:manage", label="Manage Notification Rules", description="Create and toggle automated email/event notification rules"),
        ],
    ),
    PermissionGroup(
        category="Timesheets & Time Logs",
        description="Log billable/work hours, generate periodic timesheets, and approve team submissions",
        permissions=[
            PermissionItem(key="timesheet:read", label="View Timesheets & Time Logs", description="View own time logs, breakdowns, and periodic timesheets"),
            PermissionItem(key="timesheet:write", label="Log Time & Submit Timesheets", description="Log, edit, and delete own work hours, and generate or submit timesheets"),
            PermissionItem(key="timesheet:approve", label="Approve & Reject Timesheets", description="View all team time logs/timesheets and approve or reject submitted timesheets"),
            PermissionItem(key="timesheet:manage", label="Manage All Timesheets & Logs", description="Full administrative control over all team members' time logs and timesheets"),
        ],
    ),
    PermissionGroup(
        category="Teams & Squads",
        description="Create cross-functional teams and manage team memberships",
        permissions=[
            PermissionItem(key="team:read", label="View Teams", description="View workspace teams, squads, and team memberships"),
            PermissionItem(key="team:create", label="Create Teams", description="Create new teams and assign initial members"),
            PermissionItem(key="team:update", label="Edit Teams & Members", description="Edit team details and add or remove team members"),
            PermissionItem(key="team:delete", label="Delete Teams", description="Delete teams with no assigned members"),
            PermissionItem(key="team:manage", label="Full Team Management", description="Full administrative control over all teams and memberships"),
        ],
    ),
    PermissionGroup(
        category="Approval Rules",
        description="Configure required approver roles and approval thresholds across workspace entities",
        permissions=[
            PermissionItem(key="approval:read", label="View Approval Rules", description="View approval configurations and assigned approver roles"),
            PermissionItem(key="approval:manage", label="Manage Approval Rules", description="Create, toggle, and delete approval rules"),
        ],
    ),
    PermissionGroup(
        category="Analytics & Insights",
        description="Access workspace delivery KPIs, quality charts, and team velocity dashboards",
        permissions=[
            PermissionItem(key="analytics:read", label="View Analytics & Insights", description="View workspace KPIs, defect metrics, test pass rates, and team velocity"),
        ],
    ),
    PermissionGroup(
        category="Team & Access Administration",
        description="Manage workspace users, custom roles, and security permissions",
        permissions=[
            PermissionItem(key="user:read", label="View Users", description="View team member directory and profiles"),
            PermissionItem(key="user:create", label="Invite Users", description="Invite and create new team members"),
            PermissionItem(key="user:manage", label="Manage Users", description="Activate, deactivate, or modify team members"),
            PermissionItem(key="role:read", label="View Roles", description="View roles and permission matrices"),
            PermissionItem(key="role:manage", label="Manage Roles & Permissions", description="Create, edit, and assign custom tenant roles and permissions"),
            PermissionItem(key="audit_log:read", label="View Audit Logs", description="View tenant audit logs and export audit history"),
            PermissionItem(key="admin", label="Full Workspace Administrator", description="Full administrative bypass granting all tenant permissions"),
        ],
    ),
]


class RoleService:
    @staticmethod
    def _is_system_admin_role_name(name: Optional[str]) -> bool:
        return (name or "").strip().lower() in TENANT_ADMIN_ROLE_NAMES

    @staticmethod
    def get_permission_catalog() -> List[PermissionGroup]:
        return SYSTEM_PERMISSION_GROUPS

    @staticmethod
    def list_roles(db: Session, tenant_id: UUID) -> List[RoleResponse]:
        """
        Returns all roles belonging to this tenant.
        Global platform roles (tenant_id IS NULL) are strictly excluded from tenant workspaces.
        Includes the count of active users currently assigned to each role.
        """
        cache_key = f"cache:roles:{tenant_id}"
        cached = cache_get_json(cache_key)
        if cached is not None:
            return [RoleResponse(**item) for item in cached]

        roles = (
            db.query(Role)
            .filter(
                Role.tenant_id == tenant_id,
                Role.is_active.is_(True),
            )
            .order_by(Role.role_name.asc())
            .all()
        )

        # Count users per role in this tenant
        user_counts = dict(
            db.query(User.role_id, func.count(User.id))
            .filter(User.tenant_id == tenant_id, User.is_active.is_(True))
            .group_by(User.role_id)
            .all()
        )

        res = []
        for r in roles:
            res.append(
                RoleResponse(
                    id=r.id,
                    tenant_id=r.tenant_id,
                    role_name=r.role_name,
                    description=r.description,
                    permissions=r.permissions or {},
                    is_active=r.is_active,
                    is_system=RoleService._is_system_admin_role_name(r.role_name),
                    users_count=user_counts.get(r.id, 0),
                    created_at=r.created_at,
                    updated_at=r.updated_at,
                )
            )
        cache_set_json(cache_key, [item.model_dump(mode="json") for item in res], ttl_seconds=120)
        return res

    @staticmethod
    def get_role_by_id(db: Session, role_id: UUID, tenant_id: UUID) -> Role:
        role = (
            db.query(Role)
            .filter(
                Role.id == role_id,
                Role.tenant_id == tenant_id,
            )
            .first()
        )
        if not role:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Role {role_id} not found",
            )
        return role

    @staticmethod
    def create_role(db: Session, data: RoleCreate, tenant_id: UUID) -> RoleResponse:
        """Create a new custom role specifically for this tenant."""
        clean_name = data.role_name.strip()

        # Prevent tenants from creating platform-level or reserved system admin roles
        reserved_names = {
            "platform_admin", "superadmin", "super_admin",
            "platform admin", "super admin", "platform_administrator"
        }
        if clean_name.lower() in reserved_names or RoleService._is_system_admin_role_name(clean_name):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"'{clean_name}' is a reserved system role name and cannot be created as a custom role.",
            )

        existing = (
            db.query(Role)
            .filter(
                Role.tenant_id == tenant_id,
                func.lower(Role.role_name) == clean_name.lower(),
            )
            .first()
        )
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"A role named '{clean_name}' already exists in your workspace",
            )

        new_role = Role(
            role_name=clean_name,
            description=data.description.strip() if data.description else None,
            permissions=data.permissions or {},
            tenant_id=tenant_id,
            is_active=data.is_active,
        )
        db.add(new_role)
        db.commit()
        db.refresh(new_role)
        cache_delete(f"cache:roles:{tenant_id}")

        return RoleResponse(
            id=new_role.id,
            tenant_id=new_role.tenant_id,
            role_name=new_role.role_name,
            description=new_role.description,
            permissions=new_role.permissions,
            is_active=new_role.is_active,
            is_system=False,
            users_count=0,
            created_at=new_role.created_at,
            updated_at=new_role.updated_at,
        )

    @staticmethod
    def update_role(
        db: Session, role_id: UUID, data: RoleUpdate, tenant_id: UUID
    ) -> RoleResponse:
        """Update a tenant-specific custom role."""
        role = db.query(Role).filter(Role.id == role_id).first()
        if not role:
            raise HTTPException(status_code=404, detail="Role not found")

        # Protect global system roles from tenant tampering
        if role.tenant_id is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Global system roles cannot be modified. You can create a custom role with your desired permissions instead.",
            )

        if role.tenant_id != tenant_id:
            raise HTTPException(status_code=403, detail="Role belongs to another workspace")

        if RoleService._is_system_admin_role_name(role.role_name):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="The Tenant Admin role is a fixed system role. Its permissions and feature entitlements are controlled exclusively by the subscription plan configured by the Super Administrator.",
            )

        if data.role_name is not None:
            clean_name = data.role_name.strip()
            reserved_names = {
                "platform_admin", "superadmin", "super_admin",
                "platform admin", "super admin", "platform_administrator"
            }
            if clean_name.lower() in reserved_names or RoleService._is_system_admin_role_name(clean_name):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"'{clean_name}' is a reserved system role name.",
                )
            existing = (
                db.query(Role)
                .filter(
                    Role.tenant_id == tenant_id,
                    Role.id != role_id,
                    func.lower(Role.role_name) == clean_name.lower(),
                )
                .first()
            )
            if existing:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Another role named '{clean_name}' already exists",
                )
            role.role_name = clean_name

        if data.description is not None:
            role.description = data.description.strip() if data.description else None

        if data.permissions is not None:
            role.permissions = data.permissions

        if data.is_active is not None:
            role.is_active = data.is_active

        db.commit()
        db.refresh(role)
        cache_delete(f"cache:roles:{tenant_id}")

        count = (
            db.query(User)
            .filter(User.tenant_id == tenant_id, User.role_id == role.id, User.is_active.is_(True))
            .count()
        )

        return RoleResponse(
            id=role.id,
            tenant_id=role.tenant_id,
            role_name=role.role_name,
            description=role.description,
            permissions=role.permissions,
            is_active=role.is_active,
            is_system=False,
            users_count=count,
            created_at=role.created_at,
            updated_at=role.updated_at,
        )

    @staticmethod
    def delete_role(db: Session, role_id: UUID, tenant_id: UUID) -> None:
        """Delete a tenant-specific custom role, ensuring no active users depend on it."""
        role = db.query(Role).filter(Role.id == role_id).first()
        if not role:
            raise HTTPException(status_code=404, detail="Role not found")

        if role.tenant_id is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Global system roles cannot be deleted.",
            )

        if role.tenant_id != tenant_id:
            raise HTTPException(status_code=403, detail="Role belongs to another workspace")

        if RoleService._is_system_admin_role_name(role.role_name):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="The Tenant Admin role is a fixed system role. Its permissions and feature entitlements are controlled exclusively by the subscription plan configured by the Super Administrator.",
            )

        assigned_users_count = (
            db.query(User)
            .filter(User.tenant_id == tenant_id, User.role_id == role_id, User.is_active.is_(True))
            .count()
        )
        if assigned_users_count > 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot delete role '{role.role_name}': {assigned_users_count} user(s) are currently assigned to it. Please reassign those users to another role first.",
            )

        db.delete(role)
        db.commit()
        cache_delete(f"cache:roles:{tenant_id}")

    @staticmethod
    def assign_user_role(
        db: Session, user_id: UUID, new_role_id: UUID, tenant_id: UUID
    ) -> User:
        """Assign or reassign a user's role."""
        user = db.query(User).filter(User.id == user_id, User.tenant_id == tenant_id).first()
        if not user:
            raise HTTPException(status_code=404, detail="User not found")

        role = (
            db.query(Role)
            .filter(
                Role.id == new_role_id,
                Role.tenant_id == tenant_id,
                Role.is_active.is_(True),
            )
            .first()
        )
        if not role:
            raise HTTPException(status_code=404, detail="Role not found or is inactive")

        from api.v1.endpoints.users import _ensure_admin_quota, _is_admin_role

        if (
            role.id != user.role_id
            and user.is_active
            and _is_admin_role(role)
            and not _is_admin_role(user.role)
        ):
            _ensure_admin_quota(db, tenant_id)

        user.role_id = role.id
        db.commit()
        db.refresh(user)
        cache_delete(f"cache:roles:{tenant_id}")
        return user
