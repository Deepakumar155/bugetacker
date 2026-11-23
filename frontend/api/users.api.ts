import { api } from '@/lib/api';
import { ENDPOINTS } from './endpoints';
import { mockCreateUser, mockGetTenantUsage, mockGetUsers, mockUpdateUserStatus } from './mock/mock-users';
import type { CreateUserValues } from '@/features/admin/users/schemas/create-user.schema';
import type {
  TenantUsage,
  TenantUser,
  UserListParams,
  UserListResult,
  UserRole,
} from '@/features/admin/users/types/users.types';

const MOCK = process.env.NEXT_PUBLIC_MOCK_API === 'true';

// ---- Backend response shapes (Swagger match ) ----
interface RawUser {
  id: string | number;
  first_name?: string;
  last_name?: string;
  name?: string;
  email: string;
  phone?: string | null;
  role: string;
  is_active?: boolean;
  created_at: string;
}
interface RawUserList {
  items?: RawUser[];
  data?: RawUser[];
  total?: number;
  total_count?: number;
}
interface RawUsage {
  users_used?: number;
  users_limit?: number;
  admins_used?: number;
  admins_limit?: number;
}

function toUser(r: RawUser): TenantUser {
  const first = r.first_name ?? '';
  const last = r.last_name ?? '';
  return {
    id: String(r.id),
    firstName: first,
    lastName: last,
    name: r.name ?? ([first, last].filter(Boolean).join(' ') || r.email),
    email: r.email,
    phone: r.phone ?? '',
    role: r.role as UserRole,
    isActive: r.is_active ?? true,
    createdAt: r.created_at,
  };
}

export async function getUsers(params: UserListParams): Promise<UserListResult> {
  if (MOCK) return mockGetUsers(params);
  const data = await api.get<RawUserList | RawUser[]>(ENDPOINTS.users.list, {
    params: {
      page: params.page,
      limit: params.limit,
      search: params.search || undefined,
      role: params.role !== 'all' ? params.role : undefined,
      status: params.status !== 'all' ? params.status : undefined,
    },
  });
  if (Array.isArray(data)) return { items: data.map(toUser), total: data.length };
  const list = data.items ?? data.data ?? [];
  return { items: list.map(toUser), total: data.total ?? data.total_count ?? list.length };
}

export async function getTenantUsage(): Promise<TenantUsage> {
  if (MOCK) return mockGetTenantUsage();
  const data = await api.get<RawUsage>(ENDPOINTS.users.usage);
  return {
    usersUsed: data.users_used ?? 0,
    usersLimit: data.users_limit ?? 0,
    adminsUsed: data.admins_used ?? 0,
    adminsLimit: data.admins_limit ?? 0,
  };
}

export async function createUser(v: CreateUserValues): Promise<void> {
  if (MOCK) return mockCreateUser(v);
  await api.post(ENDPOINTS.users.list, {
    first_name: v.firstName.trim(),
    last_name: v.lastName.trim(),
    email: v.email.trim(),
    phone: v.phone?.trim() || null,
    role: v.role,
    temporary_password: v.temporaryPassword,
    require_password_reset: v.requirePasswordReset,
  });
}

export async function updateUserStatus(id: string, isActive: boolean): Promise<void> {
  if (MOCK) return mockUpdateUserStatus(id, isActive);
  await api.patch(ENDPOINTS.users.status(id), { is_active: isActive });
}

export async function updateUser(id: string, data: { first_name?: string; last_name?: string; phone_number?: string; role_id?: string }): Promise<void> {
  await api.put((ENDPOINTS.userDetail as (id: string) => string)(id), data);
}

export async function resetUserPassword(id: string, newPassword: string): Promise<void> {
  await api.post((ENDPOINTS.userResetPassword as (id: string) => string)(id), { new_password: newPassword });
}
