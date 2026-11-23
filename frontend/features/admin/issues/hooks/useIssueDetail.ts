'use client';

import { useQuery } from '@tanstack/react-query';
import { getIssue } from '@/api/issues.api';
import { getIssueComments } from '@/api/issues.api';
import { getIssueHistory } from '@/api/issues.api';
import { queryKeys } from '@/lib/query-keys';

export function useIssueDetail(id: string | null) {
  return useQuery({
    queryKey: queryKeys.issues.detail(id ?? ''),
    queryFn: () => getIssue(id!),
    enabled: !!id,
  });
}

export function useIssueComments(issueId: string | null) {
  return useQuery({
    queryKey: queryKeys.issues.comments(issueId ?? ''),
    queryFn: async () => {
      const data = await getIssueComments(issueId!);
      if (Array.isArray(data)) return data;
      const d = data as Record<string, unknown>;
      return (d.items ?? d.data ?? []) as unknown[];
    },
    enabled: !!issueId,
  });
}

export function useIssueHistory(issueId: string | null) {
  return useQuery({
    queryKey: queryKeys.issues.history(issueId ?? ''),
    queryFn: async () => {
      const data = await getIssueHistory(issueId!);
      if (Array.isArray(data)) return data;
      const d = data as Record<string, unknown>;
      return (d.items ?? d.data ?? []) as unknown[];
    },
    enabled: !!issueId,
  });
}
