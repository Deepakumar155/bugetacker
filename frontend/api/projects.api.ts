import { api } from '@/lib/api';
import { ENDPOINTS } from './endpoints';
import { mockCreateProject, mockGetProjects } from './mock/mock-projects';
import type { CreateProjectValues } from '@/features/admin/projects/schemas/create-project.schema';
import type {
  Project,
  ProjectListParams,
  ProjectListResult,
  ProjectStatus,
} from '@/features/admin/projects/types/projects.types';

const MOCK = process.env.NEXT_PUBLIC_MOCK_API === 'true';

// ---- Backend response shape (Swagger match ) ----
interface RawProject {
  id: string | number;
  name: string;
  key: string;
  description?: string | null;
  status?: string;
  members_count?: number;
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
    name: r.name,
    key: r.key,
    description: r.description ?? '',
    status: (r.status as ProjectStatus) ?? 'active',
    membersCount: r.members_count ?? 0,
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

export async function createProject(v: CreateProjectValues): Promise<void> {
  if (MOCK) return mockCreateProject(v);
  await api.post(ENDPOINTS.projects.list, {
    name: v.name.trim(),
    key: v.key.trim().toUpperCase(),
    description: v.description?.trim() || null,
    status: v.status,
  });
}