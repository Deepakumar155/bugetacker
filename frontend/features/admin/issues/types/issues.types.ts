export type IssuePriority = 'critical' | 'high' | 'medium' | 'low';
export type IssueCategory = 'BUG' | 'TASK' | 'STORY' | 'EPIC';

export interface IssueAssigneeItem {
  id: string;
  name: string;
  email?: string | null;
}

export interface IssueTeamItem {
  id: string;
  name: string;
}

export interface Issue {
  id: string;
  title: string;
  issue_number?: string | number;
  issue_key?: string;
  category: IssueCategory;
  issue_category?: string;
  priority: string;
  priority_id?: string;
  priority_name?: string;
  issue_type_id?: string;
  issue_type_name?: string;
  severity?: string;
  severity_id?: string;
  severity_name?: string;
  status_name?: string;
  status_color?: string;
  project_id?: string;
  project_name?: string;
  sprint_id?: string;
  sprint_name?: string;
  milestone_id?: string;
  milestone_name?: string;
  project_module_id?: string;
  module_name?: string;
  assignee_id?: string;
  assignee_name?: string;
  assignees?: IssueAssigneeItem[];
  teams?: IssueTeamItem[];
  closed_at?: string | null;
  reporter_id?: string;
  reporter_name?: string;
  description?: string;
  steps_to_reproduce?: string;
  expected_behavior?: string;
  actual_behavior?: string;
  environment?: string;
  estimated_hours?: number;
  actual_hours?: number;
  due_date?: string | null;
  created_at: string;
  updated_at: string;
}

export interface IssueComment {
  id: string;
  content: string;
  author_name?: string;
  created_at: string;
  updated_at: string;
}

export interface IssueHistoryEntry {
  id: string;
  field_name: string;
  old_value?: string;
  new_value?: string;
  changed_by_name?: string;
  changed_at: string;
}

export interface IssueListParams {
  page: number;
  limit: number;
  search: string;
  project_id?: string;
  category?: string;
  priority?: string;
}

export interface IssueListResult {
  items: Issue[];
  total: number;
}
