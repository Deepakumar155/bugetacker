export type ProjectStatus = 'active' | 'on_hold' | 'completed';
export type ProjectStatusFilter = 'all' | ProjectStatus;

export interface Project {
  id: string;
  name: string;
  key: string; // bug ID prefix (example: BUG-101)
  description: string;
  status: ProjectStatus;
  membersCount: number;
  createdAt: string;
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

export const PROJECT_STATUS_OPTIONS: { value: ProjectStatus; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'on_hold', label: 'On Hold' },
  { value: 'completed', label: 'Completed' },
];