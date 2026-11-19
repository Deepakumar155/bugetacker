import type {
  TenantUsage,
  TenantUser,
  UserListParams,
  UserListResult,
} from '@/features/admin/users/types/users.types';
import type { CreateUserValues } from '@/features/admin/users/schemas/create-user.schema';
import { loadAdmins, loadTenants, saveTenants } from './mock-db';
import { currentTenantId, delay, readStore, writeStore } from './mock-utils';

const KEY = 'mock_tenant_users_v1';

type StoredUser = TenantUser & { tenantId: string; password: string; requirePasswordReset: boolean };

const loadStored = () => readStore<StoredUser[]>(KEY, []);

function tenantOf(tenantId: string) {
  const tenant = loadTenants().find((t) => t.id === tenantId);
  if (!tenant) throw new Error('Organization not found.');
  return tenant;
}

// Tenant create pannumbodhu vandha initial admin(s) + tenant admin create panna users
function allUsers(tenantId: string): TenantUser[] {
  const tenant = tenantOf(tenantId);
  const admins: TenantUser[] = loadAdmins()
    .filter((a) => a.tenantId === tenantId)
    .map((a) => ({
      id: `admin-${tenantId}`,
      firstName: a.firstName,
      lastName: a.lastName,
      name: `${a.firstName} ${a.lastName}`.trim(),
      email: a.email,
      phone: tenant.adminPhone ?? '',
      role: 'admin',
      isActive: true,
      createdAt: tenant.createdAt,
    }));
  const created: TenantUser[] = loadStored()
    .filter((u) => u.tenantId === tenantId)
    .map(({ tenantId: _t, password: _p, requirePasswordReset: _r, ...user }) => user);

  return [...created, ...admins].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function mockGetUsers(params: UserListParams): Promise<UserListResult> {
  await delay();
  const q = params.search.trim().toLowerCase();

  const filtered = allUsers(currentTenantId())
    .filter((u) => !q || [u.name, u.email, u.phone ?? ''].some((v) => v.toLowerCase().includes(q)))
    .filter((u) => params.role === 'all' || u.role === params.role)
    .filter((u) => params.status === 'all' || (params.status === 'active' ? u.isActive : !u.isActive));

  const start = (params.page - 1) * params.limit;
  return { items: filtered.slice(start, start + params.limit), total: filtered.length };
}

export async function mockGetTenantUsage(): Promise<TenantUsage> {
  await delay(150);
  const tenantId = currentTenantId();
  const tenant = tenantOf(tenantId);
  const users = allUsers(tenantId);
  return {
    usersUsed: users.length,
    usersLimit: tenant.maxUsers,
    adminsUsed: users.filter((u) => u.role === 'admin').length,
    adminsLimit: tenant.maxAdmins ?? 1,
  };
}

export async function mockCreateUser(v: CreateUserValues): Promise<void> {
  await delay(400);
  const tenantId = currentTenantId();
  const tenant = tenantOf(tenantId);
  const users = allUsers(tenantId);

  if (users.length >= tenant.maxUsers) {
    throw new Error(`User limit reached (${users.length}/${tenant.maxUsers}). Contact your platform administrator to increase the limit.`);
  }

  const email = v.email.trim().toLowerCase();
  const taken =
    loadAdmins().some((a) => a.email.toLowerCase() === email) ||
    loadStored().some((u) => u.email.toLowerCase() === email) ||
    loadTenants().some((t) => t.adminEmail.toLowerCase() === email);
  if (taken) throw new Error('This email is already registered.');

  const user: StoredUser = {
    id: `user-${Date.now()}`,
    tenantId,
    firstName: v.firstName.trim(),
    lastName: v.lastName.trim(),
    name: `${v.firstName.trim()} ${v.lastName.trim()}`.trim(),
    email: v.email.trim(),
    phone: v.phone?.trim() ?? '',
    role: v.role,
    isActive: true,
    createdAt: new Date().toISOString(),
    password: v.temporaryPassword,
    requirePasswordReset: v.requirePasswordReset,
  };
  writeStore(KEY, [user, ...loadStored()]);

  saveTenants(loadTenants().map((t) => (t.id === tenantId ? { ...t, usersCount: users.length + 1 } : t)));
}

export async function mockUpdateUserStatus(id: string, isActive: boolean): Promise<void> {
  await delay(200);
  if (id.startsWith('admin-')) throw new Error('Admin accounts cannot be deactivated here.');
  writeStore(KEY, loadStored().map((u) => (u.id === id ? { ...u, isActive } : u)));
}