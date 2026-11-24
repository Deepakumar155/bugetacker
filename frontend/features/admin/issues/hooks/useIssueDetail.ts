'use client';

import { useQuery } from '@tanstack/react-query';
import {
  getIssue,
  getIssueApprovals,
  getIssueComments,
  getIssueHistory,
  getIssueValidTransitions,
} from '@/api/issues.api';
import { getWorkflow, getValidWorkflowTransitions } from '@/api/configuration.api';
import { queryKeys } from '@/lib/query-keys';
import { toIssue } from './useIssues';
import type { IssueWorkflowDetail, WorkflowTransitionItem } from '../types/issues.types';
import type { WorkflowApprovalItem } from '@/features/admin/approvals/types/approvals.types';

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

export function useIssueValidTransitions(issueId: string | null, stateKey?: string | null) {
  return useQuery({
    queryKey: ['issues', issueId ?? '', 'valid-transitions', stateKey ?? ''],
    queryFn: async () => {
      const res = await getIssueValidTransitions(issueId!);
      return (Array.isArray(res) ? res : []) as WorkflowTransitionItem[];
    },
    enabled: Boolean(issueId),
  });
}

export function useIssueApprovals(issueId: string | null) {
  return useQuery({
    queryKey: ['issues', issueId ?? '', 'approvals'],
    queryFn: async () => {
      const res = await getIssueApprovals(issueId!);
      return (Array.isArray(res) ? res : []) as WorkflowApprovalItem[];
    },
    enabled: Boolean(issueId),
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
