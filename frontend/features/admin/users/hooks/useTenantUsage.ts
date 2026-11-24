'use client';

import { useQuery } from '@tanstack/react-query';
import { getTenantUsage } from '@/api/users.api';
import { queryKeys } from '@/lib/query-keys';

export function useTenantUsage(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.users.usage,
    queryFn: getTenantUsage,
    enabled: options?.enabled ?? true,
  });
}