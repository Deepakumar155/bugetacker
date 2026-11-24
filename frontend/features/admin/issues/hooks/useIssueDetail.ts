'use client';

import { useQuery } from '@tanstack/react-query';
import { getIssue, getIssueComments, getIssueHistory } from '@/api/issues.api';
import { getWorkflow, getValidWorkflowTransitions } from '@/api/configuration.api';
import { queryKeys } from '@/lib/query-keys';
import { toIssue } from './useIssues';
import type { IssueWorkflowDetail, WorkflowTransitionItem } from '../types/issues.types';

export function useIssueDetail(id: string | null) {
  return useQuery({
    queryKey: queryKeys.issues.detail(id ?? ''),
    queryFn: async () => {
      const data = await getIssue(id!);
      return toIssue(data as Record<string, any>);
    },
    enabled: !!id,
  });
}

export function useIssueWorkflow(workflowId: string | null) {
  return useQuery({
    queryKey: queryKeys.workflows.detail(workflowId ?? ''),
    queryFn: () => getWorkflow(workflowId!) as Promise<IssueWorkflowDetail>,
    enabled: Boolean(workflowId),
  });
}

export function useValidIssueTransitions(workflowId: string | null, fromStateId: string | null) {
  return useQuery({
    queryKey: ['workflows', workflowId ?? '', 'valid-transitions', fromStateId ?? ''],
    queryFn: async () => {
      const res = await getValidWorkflowTransitions(workflowId!, fromStateId!);
      return (Array.isArray(res) ? res : []) as WorkflowTransitionItem[];
    },
    enabled: Boolean(workflowId && fromStateId),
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
