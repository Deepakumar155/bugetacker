'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { transitionIssue, requestIssueTransitionApproval, updateIssue, deleteIssue } from '@/api/issues.api';
import { queryKeys } from '@/lib/query-keys';
import { toIssue } from './useIssues';

export interface TransitionIssueInput {
  transition_id: string;
  required_field_values?: Record<string, unknown>;
  comment?: string;
  time_log?: {
    hours: number;
    activity_type?: string;
    spent_date?: string;
    description?: string;
  };
}

export function useTransitionIssue(issueId: string, workflowId?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: TransitionIssueInput) => {
      const res = await transitionIssue(issueId, input as unknown as Record<string, unknown>);
      return toIssue(res as Record<string, any>);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.issues.all });
      qc.invalidateQueries({ queryKey: queryKeys.issues.detail(issueId) });
      qc.invalidateQueries({ queryKey: queryKeys.issues.history(issueId) });
      qc.invalidateQueries({ queryKey: queryKeys.issues.comments(issueId) });
      qc.invalidateQueries({ queryKey: ['issues', issueId, 'valid-transitions'] });
      qc.invalidateQueries({ queryKey: ['issues', issueId, 'approvals'] });
      if (workflowId) {
        qc.invalidateQueries({ queryKey: ['workflows', workflowId, 'valid-transitions'] });
      }
    },
  });
}

export function useRequestTransitionApproval(issueId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { transition_id: string; comment?: string }) =>
      requestIssueTransitionApproval(issueId, input as unknown as Record<string, unknown>),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.issues.all });
      qc.invalidateQueries({ queryKey: queryKeys.issues.detail(issueId) });
      qc.invalidateQueries({ queryKey: queryKeys.issues.comments(issueId) });
      qc.invalidateQueries({ queryKey: ['issues', issueId, 'valid-transitions'] });
      qc.invalidateQueries({ queryKey: ['issues', issueId, 'approvals'] });
      qc.invalidateQueries({ queryKey: ['workflowApprovals'] });
    },
  });
}

export function useUpdateIssue(issueId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: Record<string, unknown>) => {
      const res = await updateIssue(issueId, body);
      return toIssue(res as Record<string, any>);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.issues.all });
      qc.invalidateQueries({ queryKey: queryKeys.issues.detail(issueId) });
      qc.invalidateQueries({ queryKey: queryKeys.issues.history(issueId) });
    },
  });
}

export function useDeleteIssue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteIssue(id),
    onSuccess: (_, id) => {
      qc.removeQueries({ queryKey: queryKeys.issues.detail(id) });
      qc.removeQueries({ queryKey: queryKeys.issues.comments(id) });
      qc.removeQueries({ queryKey: queryKeys.issues.history(id) });
      qc.invalidateQueries({ queryKey: queryKeys.issues.all });
    },
  });
}
