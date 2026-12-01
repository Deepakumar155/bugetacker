export type DurationUnit = 'minutes' | 'hours' | 'days';
export type DemoUserStatus = 'active' | 'expired' | 'inactive';
export type DemoUserStatusFilter = 'all' | DemoUserStatus;

export interface DemoUser {
  id: string;
  firstName: string;
  lastName: string;
  name: string;
  email: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  roleId: string;
  roleName: string;
  isActive: boolean;
  isDemo: boolean;
  status: DemoUserStatus;
  demoExpiresAt: string | null;
  remainingSeconds: number | null;
  mustChangePassword: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface DemoUserListParams {
  page: number;
  limit: number;
  search: string;
  tenantId: string;
  status: DemoUserStatusFilter;
}

export interface DemoUserListResult {
  items: DemoUser[];
  total: number;
}

export interface DemoUserStats {
  totalDemoUsers: number;
  activeDemoUsers: number;
  expiredDemoUsers: number;
  inactiveDemoUsers: number;
}

export interface TenantRoleOption {
  id: string;
  roleName: string;
  description?: string | null;
}
