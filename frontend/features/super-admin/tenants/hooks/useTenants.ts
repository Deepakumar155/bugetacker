'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getTenants } from '@/api/tenants.api';
import { queryKeys } from '@/lib/query-keys';
import type { TenantListParams } from '../types/tenants.types';

export function useTenants(params: TenantListParams) {
  return useQuery({
    queryKey: queryKeys.tenants.list(params),
    queryFn: () => getTenants(params),
    placeholderData: keepPreviousData, // page maarumbodhu table flicker aagadhu
  });
}