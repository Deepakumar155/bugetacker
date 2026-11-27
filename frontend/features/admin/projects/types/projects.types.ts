export type ProjectStatus = 'active' | 'on_hold' | 'completed';
export type ProjectStatusFilter = 'all' | ProjectStatus;

export interface ProjectMetaOption {
  id: string;
  name: string;
}

export interface ProjectMetaUser {
  id: string;
  name: string;
  email: string;
  role?: string | null;
  permissions?: Record<string, boolean>;
}

export interface ProjectMetaOptions {
  methodologies: ProjectMetaOption[];
  types: ProjectMetaOption[];
  statuses: ProjectMetaOption[];
  priorities: ProjectMetaOption[];
  users: ProjectMetaUser[];
  teams?: ProjectMetaOption[];
  billing_types: string[];
  health_statuses: string[];
}

export interface ProjectTeamItem {
  id: string;
  team_id: string;
  team_name: string;
  description?: string | null;
  members_count: number;
  assigned_date: string;
}

export interface Project {
  id: string;
  name: string;
  key: string; // bug ID prefix (example: BUG-101)
  project_code?: string;
  project_name?: string;
  description: string;
  status: ProjectStatus;
  status_id?: string;
  status_name?: string;
  methodology_id?: string;
  methodology_name?: string;
  project_type_id?: string;
  project_type_name?: string;
  priority_id?: string;
  priority_name?: string;
  project_owner_id?: string;
  project_owner_name?: string;
  health_status?: string;
  start_date?: string | null;
  end_date?: string | null;
  budget?: number | null;
  billing_type?: string | null;
  membersCount: number;
  teams_count?: number;
  bugs_count?: number;
  test_cases_count?: number;
  team_member_ids?: string[];
  teams?: ProjectTeamItem[];
  createdAt: string;
}

export interface UpdateProjectValues {
  project_code?: string | null;
  project_name?: string;
  name?: string;
  methodology_id?: string | null;
  description?: string | null;
  project_type_id?: string | null;
  status_id?: string | null;
  priority_id?: string | null;
  health_status?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  project_owner_id?: string | null;
  team_member_ids?: string[];
  team_ids?: string[];
  budget?: number | null;
  billing_type?: string | null;
}

export interface ProjectListParams {
  page: number;
  limit: number;
  search: string;
  status: ProjectStatusFilter;
}

export interface ProjectListResult {
  items: Project[];
  total: number;
}

export interface CreateProjectFullValues {
  project_code: string;
  project_name: string;
  methodology_id?: string;
  description?: string;
  project_type_id?: string;
  status_id?: string;
  priority_id?: string;
  health_status?: string;
  start_date?: string;
  end_date?: string;
  project_owner_id?: string;
  team_member_ids?: string[];
  team_ids?: string[];
  budget?: string | number;
  billing_type?: string;
}

export const PROJECT_STATUS_OPTIONS: { value: ProjectStatus; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'on_hold', label: 'On Hold' },
  { value: 'completed', label: 'Completed' },
];

export interface Sprint {
  id: string;
  project_id: string;
  sprint_name: string;
  goal?: string | null;
  start_date: string;
  end_date: string;
  status_id?: string | null;
  status_name?: string | null;
  created_by?: string;
  created_by_name?: string | null;
  issues_count?: number;
  modules_count?: number;
  created_at?: string;
}

export interface Milestone {
  id: string;
  project_id: string;
  milestone_name: string;
  description?: string | null;
  planned_start_date: string;
  planned_end_date: string;
  actual_completion_date?: string | null;
  status_id?: string | null;
  status_name?: string | null;
  created_by?: string;
  created_by_name?: string | null;
  issues_count?: number;
  modules_count?: number;
  created_at?: string;
}

export interface ProjectModule {
  id: string;
  project_id: string;
  sprint_id?: string | null;
  sprint_name?: string | null;
  milestone_id?: string | null;
  milestone_name?: string | null;
  module_code?: string | null;
  module_name: string;
  description?: string | null;
  status_id?: string | null;
  status_name?: string | null;
  module_lead_id?: string | null;
  module_lead_name?: string | null;
  created_by?: string;
  created_at?: string;
}
