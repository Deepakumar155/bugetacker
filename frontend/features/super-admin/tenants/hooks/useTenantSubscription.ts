'use client';

import { useQuery } from '@tanstack/react-query';

import { getTenantSubscription } from '@/api/subscriptions.api';
import { queryKeys } from '@/lib/query-keys';

export function useTenantSubscription(
  tenantId: string,
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.subscriptions.tenant(tenantId),
    queryFn: () => getTenantSubscription(tenantId),
    enabled: enabled && !!tenantId,
    retry: false,
  });
}