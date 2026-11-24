'use client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getTestCases } from '@/api/test-management.api';
import { queryKeys } from '@/lib/query-keys';

export function useTestCases(
  params?: Record<string, unknown>,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: queryKeys.testCases.list(params ?? {}),
    queryFn: async () => {
      const data = await getTestCases(params);
      if (Array.isArray(data)) return { items: data, total: (data as unknown[]).length };
      const d = data as Record<string, unknown>;
      const items = (d.items ?? d.data ?? []) as unknown[];
      return { items, total: (d.total ?? items.length) as number };
    },
    placeholderData: keepPreviousData,
    enabled: options?.enabled ?? true,
  });
}
