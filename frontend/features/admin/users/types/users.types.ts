export type UserRole = 'admin' | 'developer' | 'tester';
export type UserRoleFilter = 'all' | UserRole;
export type UserStatusFilter = 'all' | 'active' | 'inactive';

export interface TenantUser {
  id: string;
  firstName: string;
  lastName: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

export interface UserListParams {
  page: number;
  limit: number;
  search: string;
  role: UserRoleFilter;
  status: UserStatusFilter;
}

export interface UserListResult {
  items: TenantUser[];
  total: number;
}

export interface TenantUsage {
  usersUsed: number;
  usersLimit: number;
  adminsUsed: number;
  adminsLimit: number;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  developer: 'Developer',
  tester: 'Tester',
};

export const CREATABLE_ROLE_OPTIONS: { value: 'developer' | 'tester'; label: string }[] = [
  { value: 'developer', label: 'Developer' },
  { value: 'tester', label: 'Tester' },
];