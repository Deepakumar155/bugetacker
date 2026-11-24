'use client';
import { useQuery } from '@tanstack/react-query';
import { getTestSuites } from '@/api/test-management.api';
import { queryKeys } from '@/lib/query-keys';

export function useTestSuites(
  params?: Record<string, unknown>,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: queryKeys.testSuites.list(params ?? {}),
    queryFn: async () => {
      const data = await getTestSuites(params);
      if (Array.isArray(data)) return { items: data, total: (data as unknown[]).length };
      const d = data as Record<string, unknown>;
      const items = (d.items ?? d.data ?? []) as unknown[];
      return { items, total: (d.total ?? items.length) as number };
    },
    enabled: options?.enabled ?? true,
  });
}
