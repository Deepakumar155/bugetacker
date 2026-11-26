'use client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  getTestRuns,
  getTestRun,
  getTestRunCases,
  getExecutionResults,
  getValidWorkflowTransitions,
} from '@/api/test-execution.api';
import { getWorkflow } from '@/api/configuration.api';
import { queryKeys } from '@/lib/query-keys';
import type { TestRunCaseItem } from '../types/test-management.types';
import type { Workflow, WorkflowTransition } from '@/features/admin/settings/types/settings.types';

export function useTestRuns(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: queryKeys.testRuns.list(params ?? {}),
    queryFn: async () => {
      const data = await getTestRuns(params);
      if (Array.isArray(data)) return { items: data, total: (data as unknown[]).length };
      const d = data as Record<string, unknown>;
      const items = (d.items ?? d.data ?? []) as unknown[];
      return { items, total: (d.total ?? items.length) as number };
    },
    placeholderData: keepPreviousData,
  });
}

export function useTestRun(runId: string | null) {
  return useQuery({
    queryKey: queryKeys.testRuns.detail(runId ?? ''),
    queryFn: () => getTestRun(runId!),
    enabled: !!runId,
  });
}

export function useTestRunCases(runId: string | null) {
  return useQuery({
    queryKey: ['test-runs', runId ?? '', 'cases'] as const,
    queryFn: async () => {
      const data = await getTestRunCases(runId!);
      return (Array.isArray(data) ? data : []) as TestRunCaseItem[];
    },
    enabled: !!runId,
  });
}

export function useExecutionResults(runId: string | null) {
  return useQuery({
    queryKey: queryKeys.executionResults.list(runId ?? ''),
    queryFn: async () => {
      const data = await getExecutionResults(runId!);
      if (Array.isArray(data)) return data;
      const d = data as Record<string, unknown>;
      return (d.items ?? d.data ?? []) as unknown[];
    },
    enabled: !!runId,
  });
}

export function useValidRunTransitions(workflowId?: string, fromStateId?: string) {
  return useQuery({
    queryKey: ['workflows', workflowId ?? '', 'valid-transitions', fromStateId ?? ''] as const,
    queryFn: async () => {
      const data = await getValidWorkflowTransitions(workflowId!, fromStateId!);
      return (Array.isArray(data) ? data : []) as WorkflowTransition[];
    },
    enabled: !!workflowId && !!fromStateId,
  });
}

export function useTestRunWorkflow(workflowId?: string) {
  return useQuery({
    queryKey: queryKeys.workflows.detail(workflowId ?? ''),
    queryFn: () => getWorkflow(workflowId!) as Promise<Workflow>,
    enabled: Boolean(workflowId),
  });
}
