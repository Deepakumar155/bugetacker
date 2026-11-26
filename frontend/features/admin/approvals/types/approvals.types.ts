export interface ApprovalRoleSummary {
  id: string;
  role_name: string;
}

export interface ApprovalUserSummary {
  id: string;
  name: string;
  email: string;
}

export type ApproverTargetType = 'ROLE' | 'USER';

export interface ApprovalStep {
  step_order: number;
  approver_type?: ApproverTargetType;
  rule_type: 'ANY' | 'ALL';
  approver_role_ids: string[];
  approver_roles: ApprovalRoleSummary[];
  approver_user_ids?: string[];
  approver_users?: ApprovalUserSummary[];
}

export interface ApprovalConfig {
  id: string;
  tenant_id: string;
  entity_type: string;
  event_name: string;
  approver_role_ids: string[];
  approver_roles: ApprovalRoleSummary[];
  approver_user_ids?: string[];
  approver_users?: ApprovalUserSummary[];
  approval_steps?: ApprovalStep[];
  require_all: boolean;
  min_approvals: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface WorkflowApprovalItem {
  id: string;
  tenant_id: string;
  approval_batch_id: string;
  issue_id?: string | null;
  test_run_id?: string | null;
  transition_id: string;
  step_order: number;
  rule_type: 'ANY' | 'ALL' | string;
  approver_role_id?: string | null;
  approver_user_id?: string | null;
  submitter_id: string;
  approval_status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'SUPERSEDED' | string;
  decided_by_user_id?: string | null;
  decision_notes?: string | null;
  decision_at?: string | null;
  created_at: string;

  issue_key?: string | null;
  issue_title?: string | null;
  issue_category?: string | null;
  transition_name?: string | null;
  from_state_name?: string | null;
  to_state_name?: string | null;
  submitter_name?: string | null;
  approver_role_name?: string | null;
  approver_user_name?: string | null;
  decided_by_name?: string | null;
  is_current_step: boolean;
  can_decide: boolean;
  total_steps: number;
}

export interface ApprovalConfigCreateValues {
  entity_type: string;
  event_name: string;
  approver_role_ids: string[];
  approver_user_ids?: string[];
  approval_steps?: Array<{
    step_order: number;
    approver_type?: ApproverTargetType;
    rule_type: 'ANY' | 'ALL';
    approver_role_ids: string[];
    approver_user_ids?: string[];
  }>;
  require_all: boolean;
  min_approvals: number;
  is_active?: boolean;
}

export const ENTITY_TYPE_OPTIONS = [
  { value: 'ISSUE', label: 'Issue' },
  { value: 'BUG', label: 'Bug' },
  { value: 'TIMESHEET', label: 'Timesheet' },
  { value: 'TEST_CASE', label: 'Test Case' },
  { value: 'TEST_RUN', label: 'Test Run' },
  { value: 'PROJECT', label: 'Project' },
];

export const ENTITY_EVENT_OPTIONS: Record<string, string[]> = {
  ISSUE: ['close', 'reopen', 'resolve', 'start_progress', 'submit_for_review'],
  BUG: ['close', 'reopen', 'resolve', 'triage_bug', 'start_fixing', 'submit_to_qa', 'mark_critical'],
  TIMESHEET: ['submit'],
  TEST_CASE: ['approve', 'reject', 'archive'],
  TEST_RUN: ['complete', 'sign_off', 'reopen'],
  PROJECT: ['archive', 'close', 'reactivate'],
};
