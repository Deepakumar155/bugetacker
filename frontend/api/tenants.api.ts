import { apiClient } from '@/lib/axios';
import { ENDPOINTS } from './endpoints';
import type { CreateTenantValues } from '@/features/super-admin/tenants/schemas/tenant.schema';
import type {
  Tenant,
  TenantListParams,
  TenantListResult,
  TenantStats,
} from '@/features/super-admin/tenants/types/tenants.types';
import { mockCreateTenant, mockGetStats, mockGetTenants, mockUpdateStatus } from '../api/mock/mock-db';

const MOCK = process.env.NEXT_PUBLIC_MOCK_API === 'true';
// ---- Backend response shapes (Swagger-oda match pannunga) ----
interface RawTenant {
  id: string | number;
  name: string;
  slug: string;
  plan_id?: string | number;
  plan_name?: string;
  plan?: { id?: string | number; name?: string } | null;
  users_count?: number;
  current_users?: number;
  max_users?: number;
  max_employees?: number;
  admin_email?: string;
  is_active?: boolean;
  status?: string;
  created_at: string;
}
interface RawTenantList {
  items?: RawTenant[];
  data?: RawTenant[];
  total?: number;
  total_count?: number;
}
interface RawStats {
  total_tenants?: number;
  active_tenants?: number;
  inactive_tenants?: number;
  total_users?: number;
  tenants_by_plan?: { plan_name?: string; name?: string; count: number }[];
}

function toTenant(r: RawTenant): Tenant {
  return {
    id: String(r.id),
    name: r.name,
    slug: r.slug,
    planId: String(r.plan_id ?? r.plan?.id ?? ''),
    planName: r.plan_name ?? r.plan?.name ?? '-',
    usersCount: r.users_count ?? r.current_users ?? 0,
    maxUsers: r.max_users ?? r.max_employees ?? 0,
    adminEmail: r.admin_email ?? '-',
    isActive: r.is_active ?? r.status === 'active',
    createdAt: r.created_at,
  };
}

export async function getTenants(params: TenantListParams): Promise<TenantListResult> {
    if (MOCK) return mockGetTenants(params);
  const { data } = await apiClient.get<RawTenantList | RawTenant[]>(ENDPOINTS.tenants.list, {
    params: {
      page: params.page,
      limit: params.limit,
      search: params.search || undefined,
      plan_id: params.planId !== 'all' ? params.planId : undefined,
      status: params.status !== 'all' ? params.status : undefined,
    },
  });

  // Backend simple array kudutha: filter + pagination frontend-la pannum
  if (Array.isArray(data)) {
    const q = params.search.trim().toLowerCase();
    const all = data.map(toTenant).filter((t) => {
      const matchSearch = !q || [t.name, t.slug, t.adminEmail].some((v) => v.toLowerCase().includes(q));
      const matchPlan = params.planId === 'all' || t.planId === params.planId;
      const matchStatus =
        params.status === 'all' || (params.status === 'active' ? t.isActive : !t.isActive);
      return matchSearch && matchPlan && matchStatus;
    });
    const start = (params.page - 1) * params.limit;
    return { items: all.slice(start, start + params.limit), total: all.length };
  }

  const list = data.items ?? data.data ?? [];
  return { items: list.map(toTenant), total: data.total ?? data.total_count ?? list.length };
}

export async function getTenantStats(): Promise<TenantStats> {  if (MOCK) return mockGetStats();
  const { data } = await apiClient.get<RawStats>(ENDPOINTS.tenants.stats);
  const total = data.total_tenants ?? 0;
  const active = data.active_tenants ?? 0;
  return {
    totalTenants: total,
    activeTenants: active,
    inactiveTenants: data.inactive_tenants ?? Math.max(total - active, 0),
    totalUsers: data.total_users ?? 0,
    tenantsByPlan: (data.tenants_by_plan ?? []).map((p) => ({
      name: p.plan_name ?? p.name ?? '-',
      count: p.count,
    })),
  };
}

export async function createTenant(v: CreateTenantValues): Promise<void> { if (MOCK) return mockCreateTenant(v);

  await apiClient.post(ENDPOINTS.tenants.list, {
    name: v.name.trim(),
    slug: v.slug.trim(),
    domain: v.domain?.trim() || null,
    industry: v.industry?.trim() || null,
    plan_id: v.planId,
    max_employees: Number(v.maxEmployees),
    max_admins: Number(v.maxAdmins),
    admin_first_name: v.adminFirstName.trim(),
    admin_last_name: v.adminLastName.trim(),
    admin_email: v.adminEmail.trim(),
    admin_phone: v.adminPhone?.trim() || null,
    temporary_password: v.temporaryPassword,
    require_password_reset: v.requirePasswordReset,
  });
}

export async function updateTenantStatus(id: string, isActive: boolean): Promise<void> { if (MOCK) return mockUpdateStatus(id, isActive);
  await apiClient.patch(ENDPOINTS.tenants.status(id), { is_active: isActive });
}