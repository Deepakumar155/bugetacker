export type IssuePriority = 'critical' | 'high' | 'medium' | 'low';
export type IssueCategory = 'BUG' | 'ISSUE';

export interface IssueAssigneeItem {
  id: string;
  name: string;
  email?: string | null;
}

export interface IssueTeamItem {
  id: string;
  name: string;
}

export interface WorkflowStateItem {
  id: string;
  workflow_id: string;
  name: string;
  state_category: string;
  color_hex: string;
  is_initial: boolean;
  is_terminal: boolean;
  sort_order: number;
}

export interface IssueApprovalStepPreview {
  step_order: number;
  approver_type?: 'ROLE' | 'USER' | string;
  rule_type: string;
  approver_roles: string[];
  approver_users?: string[];
}

export interface WorkflowTransitionItem {
  id: string;
  workflow_id: string;
  from_state_id: string;
  to_state_id: string;
  name: string;
  allowed_roles: string[];
  required_fields: string[];
  requires_approval: boolean;
  requires_time_log?: boolean;
  approval_rules?: Record<string, unknown>;
  approval_steps?: IssueApprovalStepPreview[];
  has_pending_approval?: boolean;
  is_allowed?: boolean;
}

export interface IssueWorkflowDetail {
  id: string;
  name: string;
  entity_type: string;
  states: WorkflowStateItem[];
  transitions: WorkflowTransitionItem[];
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
  priority_color?: string;
  issue_type_id?: string;
  issue_type_name?: string;
  severity?: string;
  severity_id?: string;
  severity_name?: string;
  severity_color?: string;
  workflow_id?: string;
  current_state_id?: string;
  status_name?: string;
  status_color?: string;
  status_category?: string;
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
  regression_flag?: boolean;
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
  sla_status?: 'ON_TRACK' | 'AT_RISK' | 'BREACHED' | 'MET' | null;
  sla_target_hours?: number | null;
  sla_due_at?: string | null;
  sla_remaining_hours?: number | null;
  sla_escalated_at?: string | null;
  sla_escalated_to?: string | null;
  created_at: string;
  updated_at: string;
}

export interface IssueComment {
  id: string;
  content: string;
  comment_body?: string;
  user_id?: string;
  author_name?: string;
  is_internal?: boolean;
  is_edited?: boolean;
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
  priority_id?: string;
  assignee_id?: string;
}

export interface IssueListResult {
  items: Issue[];
  total: number;
}
