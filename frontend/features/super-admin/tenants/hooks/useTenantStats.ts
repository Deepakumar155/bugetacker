'use client';

import { useQuery } from '@tanstack/react-query';
import { getTenantStats } from '@/api/tenants.api';
import { queryKeys } from '@/lib/query-keys';

export function useTenantStats() {
  return useQuery({
    queryKey: queryKeys.tenants.stats,
    queryFn: getTenantStats,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });
}