"""
Workspace Executive Dashboard API endpoint.
Provides a single record-scoped, permission-aware summary payload for any
authenticated tenant user (Admin, Lead, Developer, QA, or Employee).
"""
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Set
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from core.access_scope import (
    apply_issue_visibility_filter,
    get_accessible_project_ids,
    get_user_team_ids,
    is_workspace_admin,
)
from core.database import get_db
from core.cache import cache_get_json, cache_set_json
from core.dependencies import get_current_tenant_id, require_active_role
from models.issue import Issue, IssueAssignee, IssueTeam
from models.master_data import MasterDataOption
from models.project import Project
from models.test_execution import TestExecutionResult, TestRun
from models.time_log import TimeLog, Timesheet
from models.user import User
from models.workflow import WorkflowState
from services.timesheet_service import TimesheetService
from services.workflow_service import WorkflowApprovalService

router = APIRouter()

PROJECTS_VIEW_PERMS = {
    "admin",
    "project:read",
    "project:create",
    "project:update",
    "project:delete",
    "project:manage",
}
ISSUES_VIEW_PERMS = {
    "admin",
    "issue:read",
    "issue:create",
    "issue:update",
    "issue:transition",
    "issue:comment",
    "issue:delete",
    "issue:manage",
}
TESTS_VIEW_PERMS = {
    "admin",
    "test_case:read",
    "test_case:create",
    "test_case:update",
    "test_case:delete",
    "test_case:manage",
    "test_runs:read",
    "test_runs:create",
    "test_runs:update",
    "test_runs:execute",
    "test_runs:delete",
    "test:read",
    "test:write",
}
TIMESHEETS_VIEW_PERMS = {
    "admin",
    "timesheet:read",
    "timesheet:write",
    "timesheet:approve",
    "timesheet:manage",
}
USERS_VIEW_PERMS = {"admin", "user:read", "user:create", "user:manage"}

PRIO_COLORS = {
    "Critical": "#EF4444",
    "High": "#F97316",
    "Medium": "#F59E0B",
    "Low": "#10B981",
}
SEV_COLORS = {
    "Blocker": "#DC2626",
    "Critical": "#EF4444",
    "Major": "#F97316",
    "Minor": "#3B82F6",
    "Trivial": "#6B7280",
}
STATE_CAT_COLORS = {
    "OPEN": "#6366F1",
    "IN_PROGRESS": "#0EA5E9",
    "DEV": "#0EA5E9",
    "UNDER_REVIEW": "#F59E0B",
    "CLOSED": "#10B981",
    "DONE": "#10B981",
    "RESOLVED": "#10B981",
}


def _has_any_perm(user: User, required: Set[str]) -> bool:
    if is_workspace_admin(user):
        return True
    role = getattr(user, "role", None)
    if not role or not role.is_active:
        return False
    perms = role.permissions or {}
    for req in required:
        if perms.get(req) is True:
            return True
        if ":" in req:
            domain = req.split(":", 1)[0]
            if perms.get(f"{domain}:*") is True:
                return True
    return False


def _build_trend_buckets(
    issues: List[Issue],
    states_dict: Dict[UUID, WorkflowState],
    days: int,
    now: datetime,
) -> List[Dict[str, Any]]:
    """Aggregate created vs closed issues into clean chart buckets across the window."""
    if days <= 14:
        bucket_count = days
        step_days = 1
    elif days <= 45:
        bucket_count = 6
        step_days = max(1, days // bucket_count)
    else:
        bucket_count = 8
        step_days = max(1, days // bucket_count)

    start_date = (now - timedelta(days=days - 1)).date()
    buckets: List[Dict[str, Any]] = []
    for idx in range(bucket_count):
        b_start = start_date + timedelta(days=idx * step_days)
        b_end = (
            now.date()
            if idx == bucket_count - 1
            else min(now.date(), b_start + timedelta(days=step_days - 1))
        )
        label = (
            b_start.strftime("%b %d")
            if step_days == 1
            else f"{b_start.strftime('%b %d')}"
        )
        buckets.append(
            {
                "label": label,
                "start": b_start,
                "end": b_end,
                "created": 0,
                "closed": 0,
            }
        )

    for iss in issues:
        if iss.created_at:
            c_date = iss.created_at.date()
            for b in buckets:
                if b["start"] <= c_date <= b["end"]:
                    b["created"] += 1
                    break

        st = states_dict.get(iss.current_state_id)
        is_closed = bool(
            iss.closed_at
            or (st and st.state_category in ("CLOSED", "DONE", "RESOLVED"))
        )
        if is_closed:
            ref_dt = iss.closed_at or iss.updated_at or iss.created_at
            if ref_dt:
                r_date = ref_dt.date()
                for b in buckets:
                    if b["start"] <= r_date <= b["end"]:
                        b["closed"] += 1
                        break

    return [
        {"label": b["label"], "created": b["created"], "closed": b["closed"]}
        for b in buckets
    ]


@router.get(
    "/summary",
    summary="Get record-scoped workspace executive dashboard summary",
)
def get_dashboard_summary(
    project_id: Optional[UUID] = Query(None, description="Optional filter by project ID"),
    days: int = Query(30, ge=7, le=365, description="Lookback days window"),
    tenant_id: UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(require_active_role),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    allowed_project_ids = get_accessible_project_ids(db, current_user, tenant_id)
    if allowed_project_ids is not None and project_id is not None and project_id not in allowed_project_ids:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You are not assigned to this project.",
        )

    cache_key = f"cache:dashboard:{tenant_id}:{current_user.id}:{project_id or 'all'}:{days}"
    cached = cache_get_json(cache_key)
    if cached is not None:
        return cached

    can_projects = _has_any_perm(current_user, PROJECTS_VIEW_PERMS)
    can_issues = _has_any_perm(current_user, ISSUES_VIEW_PERMS)
    can_tests = _has_any_perm(current_user, TESTS_VIEW_PERMS)
    can_timesheets = _has_any_perm(current_user, TIMESHEETS_VIEW_PERMS)
    can_users = _has_any_perm(current_user, USERS_VIEW_PERMS)

    now = datetime.now(timezone.utc)
    cutoff_date = now - timedelta(days=days)

    # 1. Accessible active projects (for header dropdown & health matrix)
    projects_list: List[Project] = []
    if allowed_project_ids is None or allowed_project_ids:
        pq = db.query(Project).filter(
            Project.tenant_id == tenant_id,
            Project.is_active.is_(True),
        )
        if allowed_project_ids is not None:
            pq = pq.filter(Project.id.in_(allowed_project_ids))
        projects_list = pq.order_by(Project.created_at.desc()).all()

    project_map = {p.id: p for p in projects_list}
    scoped_projects = (
        [p for p in projects_list if p.id == project_id] if project_id else projects_list
    )

    # Shared lookups
    states_dict = {s.id: s for s in db.query(WorkflowState).all()}
    mdo_dict = {
        m.id: m.display_name
        for m in db.query(MasterDataOption)
        .filter((MasterDataOption.tenant_id == tenant_id) | (MasterDataOption.tenant_id.is_(None)))
        .all()
    }

    # 2. Issues & Defect Metrics (strictly record-scoped)
    total_issues = 0
    open_count = 0
    in_progress_count = 0
    closed_count = 0
    critical_high_open = 0
    bugs_by_state: List[Dict[str, Any]] = []
    bugs_by_priority: List[Dict[str, Any]] = []
    bugs_by_severity: List[Dict[str, Any]] = []
    issue_trend: List[Dict[str, Any]] = []
    my_assigned_issues: List[Dict[str, Any]] = []
    recent_issues: List[Dict[str, Any]] = []
    window_issues: List[Issue] = []

    if can_issues:
        base_iq = db.query(Issue).filter(
            Issue.tenant_id == tenant_id,
            Issue.is_deleted.is_(False),
        )
        if project_id:
            base_iq = base_iq.filter(Issue.project_id == project_id)
        if allowed_project_ids is not None:
            base_iq = apply_issue_visibility_filter(base_iq, db, current_user, tenant_id)

        all_visible_issues = base_iq.order_by(Issue.updated_at.desc()).all()
        window_issues = [i for i in all_visible_issues if i.created_at and i.created_at >= cutoff_date]
        total_issues = len(window_issues)

        state_counts: Dict[str, Dict[str, Any]] = {}
        priority_counts: Dict[str, int] = {}
        severity_counts: Dict[str, int] = {}

        for iss in window_issues:
            st = states_dict.get(iss.current_state_id)
            st_cat = st.state_category if st else "OPEN"
            st_name = st.name if st else "Open"
            st_color = (st.color_hex if st and st.color_hex else None) or STATE_CAT_COLORS.get(st_cat, "#6366F1")

            if st_name not in state_counts:
                state_counts[st_name] = {
                    "state": st_name,
                    "state_category": st_cat,
                    "color": st_color,
                    "count": 0,
                }
            state_counts[st_name]["count"] += 1

            prio_label = mdo_dict.get(iss.priority_id, "Medium") if iss.priority_id else "Medium"
            priority_counts[prio_label] = priority_counts.get(prio_label, 0) + 1

            if st_cat in ("CLOSED", "DONE", "RESOLVED"):
                closed_count += 1
            elif st_cat in ("IN_PROGRESS", "DEV", "UNDER_REVIEW"):
                in_progress_count += 1
                if prio_label in ("Critical", "High"):
                    critical_high_open += 1
            else:
                open_count += 1
                if prio_label in ("Critical", "High"):
                    critical_high_open += 1

            if iss.severity_id:
                sev_label = mdo_dict.get(iss.severity_id, "Major")
                severity_counts[sev_label] = severity_counts.get(sev_label, 0) + 1

        bugs_by_state = sorted(state_counts.values(), key=lambda x: x["count"], reverse=True)
        bugs_by_priority = [
            {"name": k, "count": v, "color": PRIO_COLORS.get(k, "#6366F1")}
            for k, v in sorted(priority_counts.items(), key=lambda x: x[1], reverse=True)
        ]
        bugs_by_severity = [
            {"name": k, "count": v, "color": SEV_COLORS.get(k, "#8B5CF6")}
            for k, v in sorted(severity_counts.items(), key=lambda x: x[1], reverse=True)
        ]
        issue_trend = _build_trend_buckets(window_issues, states_dict, days, now)

        # Direct + Team assigned issues for "My Focus Queue"
        user_team_ids = get_user_team_ids(db, current_user.id, tenant_id)
        direct_assigned_ids = {
            r[0]
            for r in db.query(IssueAssignee.issue_id)
            .filter(IssueAssignee.tenant_id == tenant_id, IssueAssignee.user_id == current_user.id)
            .all()
        }
        team_assigned_ids: Set[UUID] = set()
        if user_team_ids:
            team_assigned_ids = {
                r[0]
                for r in db.query(IssueTeam.issue_id)
                .filter(IssueTeam.tenant_id == tenant_id, IssueTeam.team_id.in_(user_team_ids))
                .all()
            }

        def _serialize_issue(iss: Issue) -> Dict[str, Any]:
            st = states_dict.get(iss.current_state_id)
            proj = project_map.get(iss.project_id)
            prio_label = mdo_dict.get(iss.priority_id, "Medium") if iss.priority_id else "Medium"
            return {
                "id": str(iss.id),
                "issue_key": iss.issue_key,
                "issue_category": iss.issue_category,
                "title": iss.title,
                "project_id": str(iss.project_id),
                "project_name": proj.name if proj else "",
                "status_name": st.name if st else "Open",
                "state_category": st.state_category if st else "OPEN",
                "status_color": (st.color_hex if st and st.color_hex else None)
                or STATE_CAT_COLORS.get(st.state_category if st else "OPEN", "#6366F1"),
                "priority_name": prio_label,
                "priority_color": PRIO_COLORS.get(prio_label, "#6366F1"),
                "updated_at": iss.updated_at.isoformat() if iss.updated_at else None,
            }

        for iss in all_visible_issues:
            st = states_dict.get(iss.current_state_id)
            is_terminal = bool(st and st.state_category in ("CLOSED", "DONE", "RESOLVED"))
            is_mine = (
                iss.assignee_id == current_user.id
                or iss.id in direct_assigned_ids
                or iss.id in team_assigned_ids
            )
            if is_mine and not is_terminal and len(my_assigned_issues) < 6:
                my_assigned_issues.append(_serialize_issue(iss))
            if len(recent_issues) < 6:
                recent_issues.append(_serialize_issue(iss))

    resolution_rate = round((closed_count / total_issues * 100), 1) if total_issues > 0 else 0.0

    # 3. Test Execution Pulse (strictly project-scoped)
    total_runs = 0
    total_executions = 0
    passed_executions = 0
    failed_executions = 0
    blocked_executions = 0
    test_pass_rate = 0.0
    recent_test_runs: List[Dict[str, Any]] = []
    runs_list: List[TestRun] = []
    exec_results: List[TestExecutionResult] = []

    if can_tests and (allowed_project_ids is None or allowed_project_ids):
        rq = db.query(TestRun).filter(
            TestRun.tenant_id == tenant_id,
            TestRun.is_deleted.is_(False),
            TestRun.created_at >= cutoff_date,
        )
        if project_id:
            rq = rq.filter(TestRun.project_id == project_id)
        elif allowed_project_ids is not None:
            rq = rq.filter(TestRun.project_id.in_(allowed_project_ids))
        runs_list = rq.order_by(TestRun.created_at.desc()).all()
        total_runs = len(runs_list)

        eq = (
            db.query(TestExecutionResult)
            .join(TestRun, TestExecutionResult.test_run_id == TestRun.id)
            .filter(
                TestExecutionResult.tenant_id == tenant_id,
                TestRun.is_deleted.is_(False),
                TestExecutionResult.created_at >= cutoff_date,
            )
        )
        if project_id:
            eq = eq.filter(TestRun.project_id == project_id)
        elif allowed_project_ids is not None:
            eq = eq.filter(TestRun.project_id.in_(allowed_project_ids))
        exec_results = eq.all()

        total_executions = len(exec_results)
        for r in exec_results:
            label = mdo_dict.get(r.execution_status_id, "").upper()
            if "PASS" in label:
                passed_executions += 1
            elif "FAIL" in label:
                failed_executions += 1
            elif "BLOCK" in label:
                blocked_executions += 1
        test_pass_rate = round((passed_executions / total_executions * 100), 1) if total_executions > 0 else 0.0

        for run in runs_list[:4]:
            r_res = [er for er in exec_results if er.test_run_id == run.id]
            r_pass = sum(1 for er in r_res if "PASS" in mdo_dict.get(er.execution_status_id, "").upper())
            r_fail = sum(1 for er in r_res if "FAIL" in mdo_dict.get(er.execution_status_id, "").upper())
            r_blk = sum(1 for er in r_res if "BLOCK" in mdo_dict.get(er.execution_status_id, "").upper())
            r_tot = len(r_res)
            st = states_dict.get(run.current_state_id)
            proj = project_map.get(run.project_id)
            recent_test_runs.append(
                {
                    "id": str(run.id),
                    "run_key": run.run_key,
                    "name": run.name,
                    "project_name": proj.name if proj else "",
                    "status_name": st.name if st else "Planned",
                    "passed": r_pass,
                    "failed": r_fail,
                    "blocked": r_blk,
                    "total": r_tot,
                    "pass_rate": round((r_pass / r_tot * 100), 1) if r_tot > 0 else 0.0,
                }
            )

    # 4. Time Logs & Effort (scoped)
    time_logs: List[TimeLog] = []
    logged_hours_window = 0.0
    activity_hours: List[Dict[str, Any]] = []
    if (can_timesheets or is_workspace_admin(current_user)) and (allowed_project_ids is None or allowed_project_ids):
        tlq = db.query(TimeLog).filter(
            TimeLog.tenant_id == tenant_id,
            TimeLog.spent_date >= cutoff_date.date(),
        )
        if not is_workspace_admin(current_user) and not _has_any_perm(current_user, {"timesheet:approve", "timesheet:manage"}):
            tlq = tlq.filter(TimeLog.user_id == current_user.id)
        if project_id:
            tlq = tlq.filter(TimeLog.project_id == project_id)
        elif allowed_project_ids is not None:
            tlq = tlq.filter(TimeLog.project_id.in_(allowed_project_ids))
        time_logs = tlq.all()

        if allowed_project_ids is not None and time_logs:
            tl_issue_ids = {tl.issue_id for tl in time_logs if tl.issue_id}
            visible_tl_issue_ids = (
                {
                    row[0]
                    for row in apply_issue_visibility_filter(
                        db.query(Issue.id).filter(Issue.tenant_id == tenant_id, Issue.id.in_(tl_issue_ids)),
                        db,
                        current_user,
                        tenant_id,
                    ).all()
                }
                if tl_issue_ids
                else set()
            )
            time_logs = [tl for tl in time_logs if not tl.issue_id or tl.issue_id in visible_tl_issue_ids]

        logged_hours_window = round(sum((float(tl.hours) for tl in time_logs), 0.0), 1)
        act_map: Dict[str, float] = {}
        for tl in time_logs:
            act = tl.activity_type or "General"
            act_map[act] = act_map.get(act, 0.0) + float(tl.hours)
        activity_hours = [
            {"activity": act, "hours": round(hrs, 1)}
            for act, hrs in sorted(act_map.items(), key=lambda x: x[1], reverse=True)
        ][:5]

    # 5. Pending Approvals awaiting the current user's action
    all_wf_approvals = WorkflowApprovalService.list_approvals(
        db=db,
        tenant_id=tenant_id,
        current_user=current_user,
        status_filter="PENDING",
    )
    actionable_wf = [a for a in all_wf_approvals if a.get("can_decide")]
    if project_id and actionable_wf:
        wf_issue_ids = {a["issue_id"] for a in actionable_wf if a.get("issue_id")}
        matching_issue_ids = (
            {
                r[0]
                for r in db.query(Issue.id)
                .filter(Issue.id.in_(wf_issue_ids), Issue.project_id == project_id)
                .all()
            }
            if wf_issue_ids
            else set()
        )
        actionable_wf = [a for a in actionable_wf if a.get("issue_id") in matching_issue_ids]

    pending_approvals = [
        {
            "id": str(a["id"]),
            "issue_id": str(a["issue_id"]) if a.get("issue_id") else None,
            "issue_key": a.get("issue_key"),
            "issue_title": a.get("issue_title"),
            "transition_name": a.get("transition_name"),
            "from_state_name": a.get("from_state_name"),
            "to_state_name": a.get("to_state_name"),
            "submitter_name": a.get("submitter_name"),
            "step_order": a.get("step_order", 1),
            "total_steps": a.get("total_steps", 1),
            "created_at": a["created_at"].isoformat() if a.get("created_at") else None,
        }
        for a in actionable_wf[:5]
    ]

    pending_ts_count = 0
    if TimesheetService._is_timesheet_approver(current_user, tenant_id, db):
        ts_q = db.query(Timesheet.id).filter(
            Timesheet.tenant_id == tenant_id,
            Timesheet.status == "SUBMITTED",
        )
        if not is_workspace_admin(current_user):
            ts_q = ts_q.filter(Timesheet.user_id != current_user.id)
        pending_ts_count = ts_q.count()

    # 6. Project Health Matrix
    project_health: List[Dict[str, Any]] = []
    for p in scoped_projects[:6]:
        p_issues = [i for i in window_issues if i.project_id == p.id]
        p_closed = sum(
            1
            for i in p_issues
            if states_dict.get(i.current_state_id)
            and states_dict.get(i.current_state_id).state_category in ("CLOSED", "DONE", "RESOLVED")
        )
        p_open = len(p_issues) - p_closed
        p_hours = sum(float(tl.hours) for tl in time_logs if tl.project_id == p.id)
        p_runs = [r for r in runs_list if r.project_id == p.id]
        p_run_ids = {r.id for r in p_runs}
        p_execs = [er for er in exec_results if er.test_run_id in p_run_ids]
        p_passed = sum(1 for er in p_execs if "PASS" in mdo_dict.get(er.execution_status_id, "").upper())
        project_health.append(
            {
                "project_id": str(p.id),
                "project_name": p.name,
                "project_code": p.project_code,
                "total_issues": len(p_issues),
                "open_issues": p_open,
                "closed_issues": p_closed,
                "health_score": round((p_closed / len(p_issues) * 100), 0) if p_issues else 100,
                "test_runs_count": len(p_runs),
                "pass_rate": round((p_passed / len(p_execs) * 100), 1) if p_execs else None,
                "logged_hours": round(p_hours, 1),
            }
        )

    active_members = (
        db.query(User).filter(User.tenant_id == tenant_id, User.is_active.is_(True)).count()
        if can_users
        else 0
    )

    payload = {
        "time_window_days": days,
        "visibility": {
            "projects": can_projects or can_issues or can_tests,
            "issues": can_issues,
            "tests": can_tests,
            "timesheets": can_timesheets or is_workspace_admin(current_user),
            "users": can_users,
        },
        "projects": [
            {
                "id": str(p.id),
                "name": p.name,
                "project_code": p.project_code,
                "slug": p.slug,
            }
            for p in projects_list
        ],
        "kpis": {
            "active_projects": len(scoped_projects),
            "total_issues": total_issues,
            "open_issues": open_count,
            "in_progress_issues": in_progress_count,
            "closed_issues": closed_count,
            "critical_high_open": critical_high_open,
            "resolution_rate": resolution_rate,
            "total_test_runs": total_runs,
            "test_executions": total_executions,
            "passed_executions": passed_executions,
            "failed_executions": failed_executions,
            "blocked_executions": blocked_executions,
            "test_pass_rate": test_pass_rate,
            "pending_workflow_approvals": len(actionable_wf),
            "pending_timesheet_approvals": pending_ts_count,
            "pending_approvals_total": len(actionable_wf) + pending_ts_count,
            "logged_hours_window": logged_hours_window,
            "active_members": active_members,
        },
        "bugs_by_state": bugs_by_state,
        "bugs_by_priority": bugs_by_priority,
        "bugs_by_severity": bugs_by_severity,
        "issue_trend": issue_trend,
        "my_assigned_issues": my_assigned_issues,
        "recent_issues": recent_issues,
        "pending_approvals": pending_approvals,
        "project_health": project_health,
        "recent_test_runs": recent_test_runs,
        "activity_hours": activity_hours,
    }
    cache_set_json(cache_key, payload, ttl_seconds=30)
    return payload
