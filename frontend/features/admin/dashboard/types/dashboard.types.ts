export interface DashboardProjectOption {
  id: string;
  name: string;
  project_code?: string | null;
  slug: string;
}

export interface DashboardKpis {
  active_projects: number;
  total_issues: number;
  open_issues: number;
  in_progress_issues: number;
  closed_issues: number;
  critical_high_open: number;
  resolution_rate: number;
  total_test_runs: number;
  test_executions: number;
  passed_executions: number;
  failed_executions: number;
  blocked_executions: number;
  test_pass_rate: number;
  pending_workflow_approvals: number;
  pending_timesheet_approvals: number;
  pending_approvals_total: number;
  logged_hours_window: number;
  active_members: number;
}

export interface DashboardStateMetric {
  state: string;
  state_category: string;
  color: string;
  count: number;
}

export interface DashboardNamedMetric {
  name: string;
  count: number;
  color: string;
}

export interface DashboardTrendBucket {
  label: string;
  created: number;
  closed: number;
}

export interface DashboardIssueItem {
  id: string;
  issue_key: string;
  issue_category: string;
  title: string;
  project_id: string;
  project_name: string;
  status_name: string;
  state_category: string;
  status_color: string;
  priority_name: string;
  priority_color: string;
  updated_at?: string | null;
}

export interface DashboardApprovalItem {
  id: string;
  issue_id?: string | null;
  issue_key?: string | null;
  issue_title?: string | null;
  transition_name?: string | null;
  from_state_name?: string | null;
  to_state_name?: string | null;
  submitter_name?: string | null;
  step_order: number;
  total_steps: number;
  created_at?: string | null;
}

export interface DashboardProjectHealthItem {
  project_id: string;
  project_name: string;
  project_code?: string | null;
  total_issues: number;
  open_issues: number;
  closed_issues: number;
  health_score: number;
  test_runs_count: number;
  pass_rate?: number | null;
  logged_hours: number;
}

export interface DashboardTestRunItem {
  id: string;
  run_key: string;
  name: string;
  project_name: string;
  status_name: string;
  passed: number;
  failed: number;
  blocked: number;
  total: number;
  pass_rate: number;
}

export interface DashboardActivityHour {
  activity: string;
  hours: number;
}

export interface WorkspaceDashboardSummary {
  time_window_days: number;
  visibility: {
    projects: boolean;
    issues: boolean;
    tests: boolean;
    timesheets: boolean;
    users: boolean;
  };
  projects: DashboardProjectOption[];
  kpis: DashboardKpis;
  bugs_by_state: DashboardStateMetric[];
  bugs_by_priority: DashboardNamedMetric[];
  bugs_by_severity: DashboardNamedMetric[];
  issue_trend: DashboardTrendBucket[];
  my_assigned_issues: DashboardIssueItem[];
  recent_issues: DashboardIssueItem[];
  pending_approvals: DashboardApprovalItem[];
  project_health: DashboardProjectHealthItem[];
  recent_test_runs: DashboardTestRunItem[];
  activity_hours: DashboardActivityHour[];
}
