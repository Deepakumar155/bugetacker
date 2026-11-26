'use client';

import { useQuery } from '@tanstack/react-query';
import { getWorkspaceDashboardSummary, type DashboardSummaryParams } from '@/api/dashboard.api';
import type { WorkspaceDashboardSummary } from '../types/dashboard.types';

export function useWorkspaceDashboard(params?: DashboardSummaryParams) {
  return useQuery({
    queryKey: ['workspace-dashboard', 'summary', params],
    queryFn: async () => {
      const res = await getWorkspaceDashboardSummary(params);
      return res as unknown as WorkspaceDashboardSummary;
    },
    staleTime: 30_000,
  });
}
