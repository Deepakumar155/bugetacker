'use client';

import { useTenantStats } from '@/features/super-admin/tenants/hooks/useTenantStats';

// Dashboard data ippo real API-la irundhu varudhu (tenants stats)
export function useDashboardOverview() {
  return useTenantStats();
}