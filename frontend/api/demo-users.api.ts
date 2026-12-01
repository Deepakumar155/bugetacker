import { api } from '@/lib/api';
import { ENDPOINTS } from './endpoints';
import type {
  DemoUser,
  DemoUserListParams,
  DemoUserListResult,
  DemoUserStats,
  DemoUserStatus,
  TenantRoleOption,
} from '@/features/super-admin/demo-users/types/demo-users.types';
import type {
  CreateDemoUserValues,
  EditDemoUserValues,
  ExtendDemoUserValues,
  ResetDemoPasswordValues,
} from '@/features/super-admin/demo-users/schemas/demo-user.schema';

interface RawDemoUser {
  id: string;
  first_name: string;
  last_name: string;
  name: string;
  email: string;
  tenant_id: string;
  tenant_name: string;
  tenant_slug: string;
  role_id: string;
  role_name: string;
  is_active: boolean;
  is_demo: boolean;
  status: DemoUserStatus;
  demo_expires_at: string | null;
  remaining_seconds: number | null;
  must_change_password: boolean;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

interface RawDemoUserList {
  items: RawDemoUser[];
  total: number;
}

interface RawDemoUserStats {
  total_demo_users: number;
  active_demo_users: number;
  expired_demo_users: number;
  inactive_demo_users: number;
}

interface RawTenantRoleOption {
  id: string;
  role_name: string;
  description?: string | null;
}

function toDemoUser(r: RawDemoUser): DemoUser {
  return {
    id: String(r.id),
    firstName: r.first_name ?? '',
    lastName: r.last_name ?? '',
    name: r.name ?? r.email,
    email: r.email,
    tenantId: String(r.tenant_id),
    tenantName: r.tenant_name ?? '-',
    tenantSlug: r.tenant_slug ?? '-',
    roleId: String(r.role_id),
    roleName: r.role_name ?? '-',
    isActive: Boolean(r.is_active),
    isDemo: Boolean(r.is_demo),
    status: r.status,
    demoExpiresAt: r.demo_expires_at ?? null,
    remainingSeconds: r.remaining_seconds ?? null,
    mustChangePassword: Boolean(r.must_change_password),
    notes: r.notes ?? '',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export async function getDemoUsers(params: DemoUserListParams): Promise<DemoUserListResult> {
  const data = await api.get<RawDemoUserList>(ENDPOINTS.demoUsers.list, {
    params: {
      page: params.page,
      limit: params.limit,
      search: params.search || undefined,
      tenant_id: params.tenantId !== 'all' ? params.tenantId : undefined,
      status: params.status !== 'all' ? params.status : undefined,
    },
  });
  return {
    items: (data.items ?? []).map(toDemoUser),
    total: data.total ?? 0,
  };
}

export async function getDemoUserStats(): Promise<DemoUserStats> {
  const data = await api.get<RawDemoUserStats>(ENDPOINTS.demoUsers.stats);
  return {
    totalDemoUsers: data.total_demo_users ?? 0,
    activeDemoUsers: data.active_demo_users ?? 0,
    expiredDemoUsers: data.expired_demo_users ?? 0,
    inactiveDemoUsers: data.inactive_demo_users ?? 0,
  };
}

export async function getTenantRolesForDemo(tenantId: string): Promise<TenantRoleOption[]> {
  const data = await api.get<RawTenantRoleOption[]>(ENDPOINTS.demoUsers.tenantRoles(tenantId));
  return (data ?? []).map((r) => ({
    id: String(r.id),
    roleName: r.role_name,
    description: r.description ?? null,
  }));
}

export async function createDemoUser(v: CreateDemoUserValues): Promise<DemoUser> {
  const data = await api.post<RawDemoUser>(ENDPOINTS.demoUsers.list, {
    first_name: v.firstName.trim(),
    last_name: v.lastName.trim(),
    email: v.email.trim(),
    password: v.password,
    tenant_id: v.tenantId,
    role_id: v.roleId,
    duration_value: Number(v.durationValue),
    duration_unit: v.durationUnit,
    must_change_password: v.mustChangePassword,
    notes: v.notes?.trim() || null,
  });
  return toDemoUser(data);
}

export async function updateDemoUser(id: string, v: EditDemoUserValues): Promise<DemoUser> {
  const payload: Record<string, unknown> = {
    first_name: v.firstName.trim(),
    last_name: v.lastName.trim(),
    role_id: v.roleId,
    is_active: v.isActive,
    notes: v.notes?.trim() || '',
  };
  if (v.updateExpiry && v.durationValue) {
    payload.duration_value = Number(v.durationValue);
    payload.duration_unit = v.durationUnit;
  }
  const data = await api.patch<RawDemoUser>(ENDPOINTS.demoUsers.detail(id), payload);
  return toDemoUser(data);
}

export async function extendDemoUser(id: string, v: ExtendDemoUserValues): Promise<DemoUser> {
  const data = await api.post<RawDemoUser>(ENDPOINTS.demoUsers.extend(id), {
    duration_value: Number(v.durationValue),
    duration_unit: v.durationUnit,
    from_now: v.fromNow,
    reactivate: v.reactivate,
  });
  return toDemoUser(data);
}

export async function expireDemoUserNow(id: string): Promise<DemoUser> {
  const data = await api.post<RawDemoUser>(ENDPOINTS.demoUsers.expireNow(id));
  return toDemoUser(data);
}

export async function toggleDemoUserStatus(id: string, isActive: boolean): Promise<DemoUser> {
  const data = await api.patch<RawDemoUser>(ENDPOINTS.demoUsers.status(id), {
    is_active: isActive,
  });
  return toDemoUser(data);
}

export async function resetDemoUserPassword(id: string, v: ResetDemoPasswordValues): Promise<void> {
  await api.post(ENDPOINTS.demoUsers.resetPassword(id), {
    password: v.password,
    require_password_reset: v.requirePasswordReset,
  });
}

export async function deleteDemoUser(id: string): Promise<void> {
  await api.delete(ENDPOINTS.demoUsers.detail(id));
}
