export interface PlanCount {
  name: string;
  count: number;
}

export interface DashboardOverview {
  totalTenants: number;
  activeTenants: number;
  totalUsers: number;
  inactiveTenants: number;
  tenantsByPlan: PlanCount[];
}