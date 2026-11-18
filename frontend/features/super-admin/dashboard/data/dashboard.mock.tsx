import type { DashboardOverview } from '../types/dashboard.types';

export const DASHBOARD_MOCK: DashboardOverview = {
  totalTenants: 36,
  activeTenants: 35,
  totalUsers: 177,
  inactiveTenants: 1,
  tenantsByPlan: [
    { name: 'Growth', count: 1 },
    { name: 'San22n', count: 1 },
    { name: 'Grandstone', count: 2 },
    { name: 'Gen', count: 2 },
    { name: 'Full', count: 1 },
    { name: 'Gs Shift', count: 1 },
    { name: 'Enterprise', count: 1 },
    { name: 'Business', count: 1 },
    { name: 'New-1', count: 3 },
    { name: 'Test', count: 2 },
    { name: 'Fp', count: 3 },
    { name: 'Tt', count: 2 },
    { name: 'New', count: 1 },
    { name: 'Free', count: 14 },
    { name: 'Starter', count: 1 },
  ],
};