export interface ApprovalConfig {
  id: string;
  tenant_id: string;
  entity_type: string;
  event_name: string;
  approver_role_ids: string[];
  approver_roles: { id: string; role_name: string }[];
  require_all: boolean;
  min_approvals: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ApprovalConfigCreateValues {
  entity_type: string;
  event_name: string;
  approver_role_ids: string[];
  require_all: boolean;
  min_approvals: number;
  is_active?: boolean;
}

export const ENTITY_TYPE_OPTIONS = [
  { value: 'ISSUE', label: 'Issue' },
  { value: 'BUG', label: 'Bug' },
  { value: 'TEST_CASE', label: 'Test Case' },
  { value: 'TEST_RUN', label: 'Test Run' },
  { value: 'PROJECT', label: 'Project' },
];

export const ENTITY_EVENT_OPTIONS: Record<string, string[]> = {
  ISSUE: ['close', 'reopen', 'resolve', 'escalate'],
  BUG: ['close', 'reopen', 'resolve', 'mark_critical'],
  TEST_CASE: ['approve', 'reject', 'archive'],
  TEST_RUN: ['complete', 'sign_off', 'reopen'],
  PROJECT: ['archive', 'close', 'reactivate'],
};
