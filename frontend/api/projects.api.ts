import { api } from '@/lib/api';
import { ENDPOINTS } from './endpoints';
import { mockCreateProject, mockGetProjects } from './mock/mock-projects';
import type {
  Project,
  ProjectListParams,
  ProjectListResult,
  ProjectStatus,
  ProjectMetaOptions,
  ProjectTeamItem,
  CreateProjectFullValues,
  UpdateProjectValues,
} from '@/features/admin/projects/types/projects.types';

const MOCK = process.env.NEXT_PUBLIC_MOCK_API === 'true';

// ---- Backend response shape (Swagger match ) ----
interface RawProject {
  id: string | number;
  name: string;
  key: string;
  project_code?: string;
  project_name?: string;
  description?: string | null;
  status?: string;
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
  budget?: number | string | null;
  billing_type?: string | null;
  members_count?: number;
  teams_count?: number;
  bugs_count?: number;
  test_cases_count?: number;
  team_member_ids?: string[];
  teams?: ProjectTeamItem[];
  created_at: string;
}

interface RawProjectList {
  items?: RawProject[];
  data?: RawProject[];
  total?: number;
  total_count?: number;
}

function toProject(r: RawProject): Project {
  return {
    id: String(r.id),
    name: r.project_name || r.name,
    key: r.project_code || r.key,
    project_code: r.project_code,
    project_name: r.project_name || r.name,
    description: r.description ?? '',
    status: (r.status as ProjectStatus) ?? 'active',
    status_id: r.status_id,
    status_name: r.status_name,
    methodology_id: r.methodology_id,
    methodology_name: r.methodology_name,
    project_type_id: r.project_type_id,
    project_type_name: r.project_type_name,
    priority_id: r.priority_id,
    priority_name: r.priority_name,
    project_owner_id: r.project_owner_id,
    project_owner_name: r.project_owner_name,
    health_status: r.health_status,
    start_date: r.start_date,
    end_date: r.end_date,
    budget: r.budget != null && r.budget !== '' ? Number(r.budget) : null,
    billing_type: r.billing_type,
    membersCount: r.members_count ?? 0,
    teams_count: r.teams_count ?? (r.teams?.length ?? 0),
    bugs_count: r.bugs_count ?? 0,
    test_cases_count: r.test_cases_count ?? 0,
    team_member_ids: r.team_member_ids ?? [],
    teams: r.teams ?? [],
    createdAt: r.created_at,
  };
}

export async function getProjects(params: ProjectListParams): Promise<ProjectListResult> {
  if (MOCK) return mockGetProjects(params);
  const data = await api.get<RawProjectList | RawProject[]>(ENDPOINTS.projects.list, {
    params: {
      page: params.page,
      limit: params.limit,
      search: params.search || undefined,
      status: params.status !== 'all' ? params.status : undefined,
    },
  });
  if (Array.isArray(data)) return { items: data.map(toProject), total: data.length };
  const list = data.items ?? data.data ?? [];
  return { items: list.map(toProject), total: data.total ?? data.total_count ?? list.length };
}

export async function getProject(projectId: string): Promise<Project> {
  const res = await api.get<RawProject>(ENDPOINTS.projects.detail(projectId));
  return toProject(res);
}

export async function getProjectMetaOptions(): Promise<ProjectMetaOptions> {
  return api.get<ProjectMetaOptions>(`${ENDPOINTS.projects.list}/meta/options`);
}

export async function assignProjectTeam(projectId: string, teamId: string): Promise<ProjectTeamItem> {
  return api.post<ProjectTeamItem>(`${ENDPOINTS.projects.list}/${projectId}/teams/${teamId}`);
}

export async function removeProjectTeam(projectId: string, teamId: string): Promise<void> {
  await api.delete(`${ENDPOINTS.projects.list}/${projectId}/teams/${teamId}`);
}

export async function createProject(v: CreateProjectFullValues | Record<string, unknown>): Promise<void> {
  if (MOCK) return mockCreateProject(v as any);
  await api.post(ENDPOINTS.projects.list, v);
}

export async function updateProject(
  projectId: string,
  v: UpdateProjectValues | Record<string, unknown>,
): Promise<Project> {
  const res = await api.patch<RawProject>(ENDPOINTS.projects.detail(projectId), v);
  return toProject(res);
}

export async function deleteProject(projectId: string): Promise<void> {
  await api.delete(ENDPOINTS.projects.detail(projectId));
}

export async function getProjectSprints(projectId: string) {
  return api.get(`${ENDPOINTS.projects.list}/${projectId}/sprints`);
}

export async function createProjectSprint(projectId: string, data: Record<string, unknown>) {
  return api.post(`${ENDPOINTS.projects.list}/${projectId}/sprints`, data);
}

export async function updateProjectSprint(projectId: string, sprintId: string, data: Record<string, unknown>) {
  return api.patch(`${ENDPOINTS.projects.list}/${projectId}/sprints/${sprintId}`, data);
}

export async function deleteProjectSprint(projectId: string, sprintId: string) {
  return api.delete(`${ENDPOINTS.projects.list}/${projectId}/sprints/${sprintId}`);
}

export async function getProjectMilestones(projectId: string) {
  return api.get(`${ENDPOINTS.projects.list}/${projectId}/milestones`);
}

export async function createProjectMilestone(projectId: string, data: Record<string, unknown>) {
  return api.post(`${ENDPOINTS.projects.list}/${projectId}/milestones`, data);
}

export async function getProjectModules(
  projectId: string,
  params?: { sprint_id?: string; milestone_id?: string },
) {
  return api.get(`${ENDPOINTS.projects.list}/${projectId}/modules`, { params });
}

export async function createProjectModule(projectId: string, data: Record<string, unknown>) {
  return api.post(`${ENDPOINTS.projects.list}/${projectId}/modules`, data);
}

export async function updateProjectModule(
  projectId: string,
  moduleId: string,
  data: Record<string, unknown>,
) {
  return api.patch(`${ENDPOINTS.projects.list}/${projectId}/modules/${moduleId}`, data);
}

export async function deleteProjectModule(projectId: string, moduleId: string) {
  return api.delete(`${ENDPOINTS.projects.list}/${projectId}/modules/${moduleId}`);
}
