export interface TestSuite {
  id: string;
  name: string;
  description?: string;
  parent_id?: string | null;
  project_id?: string;
  is_active: boolean;
  created_at: string;
  children?: TestSuite[];
}

export interface TestCase {
  id: string;
  project_id?: string;
  project_name?: string | null;
  project_key?: string | null;
  suite_id?: string;
  test_suite_id?: string;
  suite_name?: string | null;
  sprint_id?: string | null;
  sprint_name?: string | null;
  milestone_id?: string | null;
  milestone_name?: string | null;
  project_module_id?: string | null;
  module_name?: string | null;
  case_key?: string;
  case_number?: number;
  title: string;
  description?: string;
  preconditions?: string;
  expected_results?: string;
  priority?: string;
  priority_id?: string;
  priority_name?: string | null;
  test_type?: string;
  execution_type_id?: string;
  execution_type_name?: string | null;
  status?: string;
  workflow_id?: string;
  workflow_name?: string | null;
  current_state_id?: string;
  state_name?: string | null;
  state_color?: string | null;
  state_category?: string | null;
  allow_test_run?: boolean;
  is_active?: boolean;
  estimated_duration_sec?: number;
  custom_field_values?: Record<string, any>;
  created_by_user_id?: string;
  created_by_name?: string;
  created_by_email?: string;
  created_at: string;
  updated_at?: string;
}

export interface TestStep {
  id: string;
  test_case_id: string;
  step_number: number;
  action?: string;
  expected_result?: string;
  instruction?: string;
  test_data?: string;
  expected_outcome?: string;
}

export interface TestRunSummary {
  total: number;
  passed: number;
  failed: number;
  blocked: number;
  skipped: number;
  untested: number;
  not_run: number;
}

export interface TestRun {
  id: string;
  run_key?: string;
  name: string;
  project_id?: string;
  sprint_id?: string | null;
  sprint_name?: string | null;
  milestone_id?: string | null;
  milestone_name?: string | null;
  project_module_id?: string | null;
  module_name?: string | null;
  selected_case_count?: number;
  workflow_id?: string;
  workflow_name?: string | null;
  current_state_id?: string;
  status?: string;
  status_color?: string;
  execution_type?: string;
  environment?: string;
  description?: string;
  created_by_user_id?: string;
  created_by_name?: string;
  assigned_to_user_id?: string;
  assigned_to_name?: string;
  summary?: TestRunSummary | null;
  created_at: string;
}

export interface TestRunCaseItem {
  id: string;
  test_run_id: string;
  test_case_id: string;
  sort_order: number;
  case_key?: string | null;
  title?: string | null;
  priority_name?: string | null;
  execution_type_name?: string | null;
  sprint_id?: string | null;
  sprint_name?: string | null;
  milestone_id?: string | null;
  milestone_name?: string | null;
  project_module_id?: string | null;
  module_name?: string | null;
}

export interface ExecutionResult {
  id: string;
  test_run_id: string;
  test_case_id: string;
  test_case_title?: string;
  test_case_key?: string;
  status: string;
  status_label?: string;
  notes?: string;
  actual_result?: string;
  comments?: string;
  execution_time_ms?: number;
  defect_issue_id?: string;
  executed_by_user_id?: string;
  executed_by_name?: string;
  executed_by_email?: string;
  executed_at?: string;
  attempt_number?: number;
}
