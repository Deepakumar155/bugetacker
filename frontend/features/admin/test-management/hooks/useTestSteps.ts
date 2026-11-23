'use client';
import { useQuery } from '@tanstack/react-query';
import { getTestSteps } from '@/api/test-management.api';
import { queryKeys } from '@/lib/query-keys';

export function useTestSteps(testCaseId: string | null) {
  return useQuery({
    queryKey: queryKeys.testCases.steps(testCaseId ?? ''),
    queryFn: async () => {
      const data = await getTestSteps(testCaseId!);
      if (Array.isArray(data)) return data;
      const d = data as Record<string, unknown>;
      return (d.items ?? d.data ?? []) as unknown[];
    },
    enabled: !!testCaseId,
  });
}
