export interface MasterDataOption {
  id: string;
  category: string;
  name: string;
  code: string;
  color?: string;
  is_active: boolean;
  display_order: number;
}

export interface FieldDefinition {
  id: string;
  entity_type: string;
  name: string;
  label: string;
  field_type: 'TEXT' | 'NUMBER' | 'DATE' | 'SELECT' | 'BOOLEAN';
  is_required: boolean;
  is_active: boolean;
  options?: string[];
}

export interface Workflow {
  id: string;
  name: string;
  scope: string;
  is_active: boolean;
  is_default: boolean;
  created_at: string;
}

export interface WorkflowState {
  id: string;
  workflow_id: string;
  name: string;
  category?: string;
  color?: string;
  is_initial: boolean;
  is_terminal: boolean;
  is_active: boolean;
  display_order: number;
}

export interface WorkflowTransition {
  id: string;
  workflow_id: string;
  name: string;
  from_state_id?: string;
  to_state_id: string;
  required_role?: string;
}

export interface NotificationRule {
  id: string;
  event_type: string;
  channel: string;
  role_filter?: string;
  is_active: boolean;
}
