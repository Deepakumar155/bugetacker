export type TenantStatusFilter = 'all' | 'active' | 'inactive';

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  planId: string;
  planName: string;
  usersCount: number;
  maxUsers: number;
  adminEmail: string;
   adminPhone?: string;     
  domain?: string;         
  industry?: string;       
  maxAdmins?: number; 
  isActive: boolean;
  createdAt: string;
}

export interface TenantListParams {
  page: number;
  limit: number;
  search: string;
  planId: string; // 'all' or plan id
  status: TenantStatusFilter;
}

export interface TenantListResult {
  items: Tenant[];
  total: number;
}

export interface PlanCount {
  name: string;
  count: number;
}

export interface TenantStats {
  totalTenants: number;
  activeTenants: number;
  inactiveTenants: number;
  totalUsers: number;
  tenantsByPlan: PlanCount[];
}

export interface Plan {
  id: string;
  name: string;
  maxUsers?: number;
}