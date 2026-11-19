import type {
  Project,
  ProjectListParams,
  ProjectListResult,
} from '@/features/admin/projects/types/projects.types';
import type { CreateProjectValues } from '@/features/admin/projects/schemas/create-project.schema';
import { currentTenantId, delay, readStore, writeStore } from './mock-utils';

const KEY = 'mock_projects_v1';

type StoredProject = Project & { tenantId: string };

const load = () => readStore<StoredProject[]>(KEY, []);

export async function mockGetProjects(params: ProjectListParams): Promise<ProjectListResult> {
  await delay();
  const tenantId = currentTenantId();
  const q = params.search.trim().toLowerCase();

  const filtered = load()
    .filter((p) => p.tenantId === tenantId)
    .filter((p) => !q || [p.name, p.key, p.description].some((v) => v.toLowerCase().includes(q)))
    .filter((p) => params.status === 'all' || p.status === params.status)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const start = (params.page - 1) * params.limit;
  const items = filtered.slice(start, start + params.limit).map(({ tenantId: _t, ...project }) => project);
  return { items, total: filtered.length };
}

export async function mockCreateProject(v: CreateProjectValues): Promise<void> {
  await delay(400);
  const tenantId = currentTenantId();
  const list = load();
  const mine = list.filter((p) => p.tenantId === tenantId);

  if (mine.some((p) => p.name.toLowerCase() === v.name.trim().toLowerCase())) {
    throw new Error('A project with this name already exists.');
  }
  if (mine.some((p) => p.key === v.key.trim().toUpperCase())) {
    throw new Error('Project key already in use. Try another one.');
  }

  const project: StoredProject = {
    id: `proj-${Date.now()}`,
    tenantId,
    name: v.name.trim(),
    key: v.key.trim().toUpperCase(),
    description: v.description?.trim() ?? '',
    status: v.status,
    membersCount: 0,
    createdAt: new Date().toISOString(),
  };
  writeStore(KEY, [project, ...list]);
}