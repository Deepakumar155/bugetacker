'use client';

import { useQuery } from '@tanstack/react-query';
import { getTenantStats } from '@/api/tenants.api';
import { queryKeys } from '@/lib/query-keys';

// Dashboard-um Tenants page-um idhe hook use pannum, so rendum eppavum sync-la irukkum
export function useTenantStats() {
  return useQuery({
    queryKey: queryKeys.tenants.stats,
    queryFn: getTenantStats,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });
}