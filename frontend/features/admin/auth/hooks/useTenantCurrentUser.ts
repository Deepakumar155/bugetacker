'use client';

import { useQuery } from '@tanstack/react-query';
import { getTenantMe } from '@/api/tenant-auth.api';
import { queryKeys } from '@/lib/query-keys';

export function useTenantCurrentUser() {
  return useQuery({
    queryKey: queryKeys.tenantAuth.me,
    queryFn: getTenantMe,
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}