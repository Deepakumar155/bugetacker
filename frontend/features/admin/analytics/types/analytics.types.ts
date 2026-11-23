export interface AnalyticsKPIs {
  total_issues: number;
  open_issues: number;
  in_progress_issues: number;
  closed_issues: number;
  resolution_rate: number;
  reopened_count: number;
  reopen_rate: number;
  total_test_runs: number;
  test_executions: number;
  passed_executions: number;
  failed_executions: number;
  blocked_executions: number;
  test_pass_rate: number;
  total_logged_hours: number;
  active_projects: number;
  team_members: number;
}

export interface BugMetricItem {
  name: string;
  count: number;
  color?: string;
}

export interface BugStateItem {
  state: string;
  count: number;
}

export interface ActivityHoursItem {
  activity: string;
  hours: number;
}

export interface ProjectHealthItem {
  project_id: string;
  project_name: string;
  project_slug: string;
  total_issues: number;
  open_issues: number;
  closed_issues: number;
  logged_hours: number;
  health_score: number;
}

export interface TopContributorItem {
  user_id: string;
  name: string;
  email: string;
  closed_issues: number;
  logged_hours: number;
}

export interface AnalyticsOverviewResponse {
  time_window_days: number;
  kpis: AnalyticsKPIs;
  bugs_by_priority: BugMetricItem[];
  bugs_by_severity: BugMetricItem[];
  bugs_by_state: BugStateItem[];
  activity_hours: ActivityHoursItem[];
  project_health: ProjectHealthItem[];
  top_contributors: TopContributorItem[];
}
