'use client';

import { useTenantStats } from '@/features/super-admin/tenants/hooks/useTenantStats';

export function useDashboardOverview() {
  return useTenantStats();
}