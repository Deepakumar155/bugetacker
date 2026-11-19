'use client';

import { useQuery } from '@tanstack/react-query';
import { getPlanList } from '@/api/plans.api';
import { queryKeys } from '@/lib/query-keys';

export function usePlanList() {
  return useQuery({ queryKey: queryKeys.plans.list, queryFn: getPlanList });
}