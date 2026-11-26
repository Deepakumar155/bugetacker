'use client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getTestCases } from '@/api/test-management.api';
import { getWorkflow, getValidWorkflowTransitions } from '@/api/configuration.api';
import { queryKeys } from '@/lib/query-keys';
import type { Workflow, WorkflowTransition } from '@/features/admin/settings/types/settings.types';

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

export function useTestCaseWorkflow(workflowId?: string | null) {
  return useQuery({
    queryKey: queryKeys.workflows.detail(workflowId ?? ''),
    queryFn: () => getWorkflow(workflowId!) as Promise<Workflow>,
    enabled: Boolean(workflowId),
  });
}

export function useValidTestCaseTransitions(workflowId?: string | null, fromStateId?: string | null) {
  return useQuery({
    queryKey: ['workflows', workflowId ?? '', 'valid-transitions', fromStateId ?? ''] as const,
    queryFn: async () => {
      const data = await getValidWorkflowTransitions(workflowId!, fromStateId!);
      return (Array.isArray(data) ? data : []) as WorkflowTransition[];
    },
    enabled: Boolean(workflowId && fromStateId),
  });
}
