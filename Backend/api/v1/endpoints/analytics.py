"""
Analytics & Insights API endpoint.
Provides real-time KPIs, defect density, velocity, test execution metrics, and team performance breakdowns.
"""
import uuid
from typing import Optional, List, Dict, Any
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from sqlalchemy import func, text, and_

from core.access_scope import apply_issue_visibility_filter, get_accessible_project_ids
from core.database import get_db
from core.cache import cache_get_json, cache_set_json
from core.dependencies import get_current_tenant_id, has_permission, require_any_permission
from models.user import User
from models.issue import Issue, IssueHistory
from models.project import Project
from models.workflow import WorkflowState
from models.master_data import MasterDataOption
from models.time_log import TimeLog
from models.test_execution import TestRun, TestExecutionResult

router = APIRouter()


@router.get(
    "/overview",
    summary="Get workspace analytics overview, KPIs, and visual metric breakdowns"
)
def get_analytics_overview(
    project_id: Optional[uuid.UUID] = Query(None, description="Optional filter by project ID"),
    days: Optional[int] = Query(30, ge=1, le=365, description="Lookback days window"),
    tenant_id: uuid.UUID = Depends(get_current_tenant_id),
    current_user: User = Depends(
        require_any_permission(
            "admin",
            "analytics:read",
        )
    ),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    cutoff_date = datetime.now(timezone.utc) - timedelta(days=days)
    allowed_project_ids = get_accessible_project_ids(db, current_user, tenant_id)
    if allowed_project_ids is not None and project_id is not None and project_id not in allowed_project_ids:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You are not assigned to this project.",
        )

    cache_key = f"cache:analytics:{tenant_id}:{current_user.id}:{project_id or 'all'}:{days}"
    cached = cache_get_json(cache_key)
    if cached is not None:
        return cached

    # 1. Base Issue Query
    issue_query = db.query(Issue).filter(
        Issue.tenant_id == tenant_id,
        Issue.is_deleted.is_(False),
        Issue.created_at >= cutoff_date
    )
    if project_id:
        issue_query = issue_query.filter(Issue.project_id == project_id)
    if allowed_project_ids is not None:
        issue_query = apply_issue_visibility_filter(issue_query, db, current_user, tenant_id)

    total_issues = issue_query.count()

    # Get states for status categorisation
    states_dict = {
        s.id: s for s in db.query(WorkflowState).all()
    }

    # Fetch issues for in-memory grouping
    issues_list = issue_query.all()

    closed_count = 0
    open_count = 0
    in_progress_count = 0
    reopened_count = 0

    state_counts: Dict[str, int] = {}
    priority_counts: Dict[str, int] = {}
    severity_counts: Dict[str, int] = {}

    # Load master data options for labels
    mdo_dict = {
        m.id: m.display_name for m in db.query(MasterDataOption).filter(MasterDataOption.tenant_id == tenant_id).all()
    }
    # Also load global master data
    global_mdos = {
        m.id: m.display_name for m in db.query(MasterDataOption).filter(MasterDataOption.tenant_id == None).all()
    }
    mdo_dict.update(global_mdos)

    # Identify issues that have ever been reopened via state transition history
    closed_state_names_lower = {
        (s.name or "").strip().lower()
        for s in states_dict.values()
        if s.state_category == "CLOSED" and s.name
    }
    issue_ids_list = [iss.id for iss in issues_list]
    reopened_issue_ids = set()
    ever_closed_issue_ids = set()
    if issue_ids_list:
        hist_rows = (
            db.query(IssueHistory.issue_id, IssueHistory.old_value, IssueHistory.new_value)
            .filter(
                IssueHistory.tenant_id == tenant_id,
                IssueHistory.issue_id.in_(issue_ids_list),
                IssueHistory.field_name == "current_state_id",
            )
            .all()
        )
        for h_issue_id, h_old, h_new in hist_rows:
            old_l = (h_old or "").strip().lower()
            new_l = (h_new or "").strip().lower()
            if old_l in closed_state_names_lower and new_l not in closed_state_names_lower:
                reopened_issue_ids.add(h_issue_id)
                ever_closed_issue_ids.add(h_issue_id)
            if new_l in closed_state_names_lower:
                ever_closed_issue_ids.add(h_issue_id)

    for iss in issues_list:
        st = states_dict.get(iss.current_state_id)
        st_category = st.state_category if st else "OPEN"
        st_name = st.name if st else "Open"

        state_counts[st_name] = state_counts.get(st_name, 0) + 1

        if st_category in ("CLOSED", "DONE", "RESOLVED"):
            closed_count += 1
            ever_closed_issue_ids.add(iss.id)
        elif st_category in ("IN_PROGRESS", "DEV"):
            in_progress_count += 1
        else:
            open_count += 1

        if iss.closed_at and st_category not in ("CLOSED", "DONE", "RESOLVED"):
            reopened_issue_ids.add(iss.id)
            ever_closed_issue_ids.add(iss.id)

        prio_label = mdo_dict.get(iss.priority_id, "Medium")
        priority_counts[prio_label] = priority_counts.get(prio_label, 0) + 1

        if iss.severity_id:
            sev_label = mdo_dict.get(iss.severity_id, "Major")
            severity_counts[sev_label] = severity_counts.get(sev_label, 0) + 1

    reopened_count = len(reopened_issue_ids)
    ever_closed_count = len(ever_closed_issue_ids)
    resolution_rate = round((closed_count / total_issues * 100), 1) if total_issues > 0 else 0.0
    reopen_rate = round((reopened_count / ever_closed_count * 100), 1) if ever_closed_count > 0 else 0.0

    # 2. Test Execution Runs & Results
    if allowed_project_ids is not None and not allowed_project_ids:
        total_runs = 0
        results = []
    else:
        run_query = db.query(TestRun).filter(
            TestRun.tenant_id == tenant_id,
            TestRun.is_deleted.is_(False),
            TestRun.created_at >= cutoff_date
        )
        if project_id:
            run_query = run_query.filter(TestRun.project_id == project_id)
        elif allowed_project_ids is not None:
            run_query = run_query.filter(TestRun.project_id.in_(allowed_project_ids))
        total_runs = run_query.count()

        exec_query = db.query(TestExecutionResult).join(
            TestRun, TestExecutionResult.test_run_id == TestRun.id
        ).filter(
            TestExecutionResult.tenant_id == tenant_id,
            TestRun.is_deleted.is_(False),
            TestExecutionResult.created_at >= cutoff_date
        )
        if project_id:
            exec_query = exec_query.filter(TestRun.project_id == project_id)
        elif allowed_project_ids is not None:
            exec_query = exec_query.filter(TestRun.project_id.in_(allowed_project_ids))
        results = exec_query.all()
    total_executions = len(results)
    passed_executions = sum(1 for r in results if "PASS" in mdo_dict.get(r.execution_status_id, "").upper())
    failed_executions = sum(1 for r in results if "FAIL" in mdo_dict.get(r.execution_status_id, "").upper())
    blocked_executions = sum(1 for r in results if "BLOCK" in mdo_dict.get(r.execution_status_id, "").upper())
    test_pass_rate = round((passed_executions / total_executions * 100), 1) if total_executions > 0 else 0.0

    # 3. Time Logs Analytics
    if allowed_project_ids is not None and not allowed_project_ids:
        time_logs = []
    else:
        tlog_query = db.query(TimeLog).filter(
            TimeLog.tenant_id == tenant_id,
            TimeLog.spent_date >= cutoff_date.date()
        )
        can_view_team_logs = (
            allowed_project_ids is None
            or has_permission(current_user, "timesheet:approve")
            or has_permission(current_user, "timesheet:manage")
        )
        if not can_view_team_logs:
            tlog_query = tlog_query.filter(TimeLog.user_id == current_user.id)
        if project_id:
            tlog_query = tlog_query.filter(TimeLog.project_id == project_id)
        elif allowed_project_ids is not None:
            tlog_query = tlog_query.filter(TimeLog.project_id.in_(allowed_project_ids))

        time_logs = tlog_query.all()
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
    total_logged_hours = sum((float(tl.hours) for tl in time_logs), 0.0)

    # Activity breakdown
    activity_map: Dict[str, float] = {}
    for tl in time_logs:
        act = tl.activity_type or "General"
        activity_map[act] = activity_map.get(act, 0.0) + float(tl.hours)

    activity_distribution = [
        {"activity": act, "hours": round(hrs, 1)}
        for act, hrs in sorted(activity_map.items(), key=lambda x: x[1], reverse=True)
    ]

    # 4. Project Health Breakdown
    if allowed_project_ids is not None and not allowed_project_ids:
        projects_list = []
    else:
        projects_query = db.query(Project).filter(Project.tenant_id == tenant_id, Project.is_active == True)
        if project_id:
            projects_query = projects_query.filter(Project.id == project_id)
        elif allowed_project_ids is not None:
            projects_query = projects_query.filter(Project.id.in_(allowed_project_ids))
        projects_list = projects_query.all()

    project_health = []
    for p in projects_list:
        p_issues = [i for i in issues_list if i.project_id == p.id]
        p_closed = sum(1 for i in p_issues if states_dict.get(i.current_state_id) and states_dict.get(i.current_state_id).state_category in ("CLOSED", "DONE", "RESOLVED"))
        p_open = len(p_issues) - p_closed
        p_hours = sum(float(tl.hours) for tl in time_logs if tl.project_id == p.id)

        project_health.append({
            "project_id": str(p.id),
            "project_name": p.name,
            "project_slug": p.slug,
            "total_issues": len(p_issues),
            "open_issues": p_open,
            "closed_issues": p_closed,
            "logged_hours": round(p_hours, 1),
            "health_score": round((p_closed / len(p_issues) * 100), 0) if len(p_issues) > 0 else 100,
        })

    # 5. Team Velocity & Top Contributors
    user_issue_closed: Dict[uuid.UUID, int] = {}
    user_hours: Dict[uuid.UUID, float] = {}

    for iss in issues_list:
        if iss.assignee_id:
            st = states_dict.get(iss.current_state_id)
            if st and st.state_category in ("CLOSED", "DONE", "RESOLVED"):
                user_issue_closed[iss.assignee_id] = user_issue_closed.get(iss.assignee_id, 0) + 1

    for tl in time_logs:
        user_hours[tl.user_id] = user_hours.get(tl.user_id, 0.0) + float(tl.hours)

    all_user_ids = set(user_issue_closed.keys()).union(user_hours.keys())
    users_info = {
        u.id: u for u in db.query(User).filter(User.id.in_(all_user_ids)).all()
    } if all_user_ids else {}

    top_contributors = []
    for uid in all_user_ids:
        usr = users_info.get(uid)
        if usr:
            top_contributors.append({
                "user_id": str(uid),
                "name": f"{usr.first_name} {usr.last_name}".strip() or usr.email,
                "email": usr.email,
                "closed_issues": user_issue_closed.get(uid, 0),
                "logged_hours": round(user_hours.get(uid, 0.0), 1),
            })

    top_contributors.sort(key=lambda x: (x["closed_issues"], x["logged_hours"]), reverse=True)

    # Priority breakdown with colors
    PRIO_COLORS = {
        "Critical": "#EF4444",
        "High": "#F97316",
        "Medium": "#F59E0B",
        "Low": "#10B981",
    }
    bugs_by_priority = [
        {"name": k, "count": v, "color": PRIO_COLORS.get(k, "#6366F1")}
        for k, v in priority_counts.items()
    ]

    # Severity breakdown
    SEV_COLORS = {
        "Blocker": "#DC2626",
        "Critical": "#EF4444",
        "Major": "#F97316",
        "Minor": "#3B82F6",
        "Trivial": "#6B7280",
    }
    bugs_by_severity = [
        {"name": k, "count": v, "color": SEV_COLORS.get(k, "#8B5CF6")}
        for k, v in severity_counts.items()
    ]

    # Bugs by state
    bugs_by_state = [
        {"state": k, "count": v}
        for k, v in sorted(state_counts.items(), key=lambda x: x[1], reverse=True)
    ]

    total_active_members = db.query(User).filter(User.tenant_id == tenant_id, User.is_active == True).count()

    payload = {
        "time_window_days": days,
        "kpis": {
            "total_issues": total_issues,
            "open_issues": open_count,
            "in_progress_issues": in_progress_count,
            "closed_issues": closed_count,
            "resolution_rate": resolution_rate,
            "reopened_count": reopened_count,
            "reopen_rate": reopen_rate,
            "total_test_runs": total_runs,
            "test_executions": total_executions,
            "passed_executions": passed_executions,
            "failed_executions": failed_executions,
            "blocked_executions": blocked_executions,
            "test_pass_rate": test_pass_rate,
            "total_logged_hours": round(total_logged_hours, 1),
            "active_projects": len(projects_list),
            "team_members": total_active_members,
        },
        "bugs_by_priority": bugs_by_priority,
        "bugs_by_severity": bugs_by_severity,
        "bugs_by_state": bugs_by_state,
        "activity_hours": activity_distribution,
        "project_health": project_health,
        "top_contributors": top_contributors[:5],
    }
    cache_set_json(cache_key, payload, ttl_seconds=45)
    return payload
