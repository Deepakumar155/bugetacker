export type UserRole = string;
export type UserRoleFilter = 'all' | string;
export type UserStatusFilter = 'all' | 'active' | 'inactive';

export interface TenantUser {
  id: string;
  firstName: string;
  lastName: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  permissions?: Record<string, boolean>;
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
