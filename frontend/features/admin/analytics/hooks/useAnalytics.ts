'use client';

import { useQuery } from '@tanstack/react-query';
import { getAnalyticsOverview, type AnalyticsFilterParams } from '@/api/analytics.api';
import type { AnalyticsOverviewResponse } from '../types/analytics.types';

export function useAnalyticsOverview(
  params?: AnalyticsFilterParams,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: ['analytics', 'overview', params],
    queryFn: async () => {
      const res = await getAnalyticsOverview(params);
      return res as unknown as AnalyticsOverviewResponse;
    },
    enabled: options?.enabled ?? true,
  });
}
