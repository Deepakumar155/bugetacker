'use client';

import { useQuery } from '@tanstack/react-query';
import { getPlans } from '@/api/plans.api';
import { queryKeys } from '@/lib/query-keys';

export function usePlans() {
  return useQuery({ queryKey: queryKeys.plans.options, queryFn: getPlans, staleTime: 5 * 60_000 });
}