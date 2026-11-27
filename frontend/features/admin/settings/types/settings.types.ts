export type MasterDataCategory =
  | 'ISSUE_TYPE'
  | 'PRIORITY'
  | 'SEVERITY'
  | 'TEST_STATUS'
  | 'EXECUTION_TYPE';

export interface MasterDataOption {
  id: string;
  tenant_id?: string | null;
  project_id?: string | null;
  category: MasterDataCategory | string;
  code: string;
  display_name: string;
  color_hex?: string | null;
  icon?: string | null;
  sort_order: number;
  is_system: boolean;
  is_active: boolean;
  metadata?: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
}

export type FieldEntityType = 'ISSUE' | 'BUG' | 'TEST_CASE';

export type FieldDataType =
  | 'STRING'
  | 'INTEGER'
  | 'DECIMAL'
  | 'BOOLEAN'
  | 'DATE'
  | 'SINGLE_SELECT'
  | 'MULTI_SELECT'
  | 'URL';

export interface FieldDefinition {
  id: string;
  tenant_id?: string | null;
  project_id?: string | null;
  entity_type: FieldEntityType | string;
  field_key: string;
  field_label: string;
  field_type: FieldDataType;
  is_required: boolean;
  is_active: boolean;
  default_value?: unknown;
  validation_rules?: {
    allowed_options?: string[];
    [key: string]: unknown;
  };
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export type WorkflowEntityType = 'ISSUE' | 'BUG' | 'TEST_CASE' | 'TEST_RUN';

export type WorkflowStateCategory =
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'UNDER_REVIEW'
  | 'RESOLVED'
  | 'CLOSED';

export interface WorkflowStateRules {
  allow_edit?: boolean;
  allow_time_log?: boolean;
  allow_test_run?: boolean;
  allow_execution?: boolean;
  allow_case_changes?: boolean;
}

export interface WorkflowState {
  id: string;
  workflow_id: string;
  name: string;
  state_category: WorkflowStateCategory | string;
  color_hex: string;
  is_initial: boolean;
  is_terminal: boolean;
  sort_order: number;
  rules?: WorkflowStateRules;
  created_at?: string;
}

export interface WorkflowTransition {
  id: string;
  workflow_id: string;
  from_state_id: string;
  to_state_id: string;
  name: string;
  allowed_roles: string[];
  required_fields: string[];
  requires_approval: boolean;
  requires_time_log?: boolean;
  approval_rules: Record<string, unknown>;
  is_allowed?: boolean;
  created_at?: string;
}

export interface Workflow {
  id: string;
  tenant_id?: string | null;
  project_id?: string | null;
  name: string;
  entity_type: WorkflowEntityType | string;
  description?: string | null;
  is_default: boolean;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
  states?: WorkflowState[];
  transitions?: WorkflowTransition[];
}

export interface WorkflowDefaultSummaryItem {
  entity_type: WorkflowEntityType | string;
  is_system_default: boolean;
  workflow: Workflow;
}

export interface NotificationRule {
  id: string;
  tenant_id?: string;
  project_id?: string | null;
  event_type: string;
  target_role_id?: string | null;
  target_channel: 'EMAIL' | 'IN_APP' | string;
  is_active: boolean;
  template_config?: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
}
