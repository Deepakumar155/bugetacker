'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { transitionIssue, updateIssue, deleteIssue } from '@/api/issues.api';
import { queryKeys } from '@/lib/query-keys';
import { toIssue } from './useIssues';

export interface TransitionIssueInput {
  transition_id: string;
  required_field_values?: Record<string, unknown>;
  comment?: string;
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
      if (workflowId) {
        qc.invalidateQueries({ queryKey: ['workflows', workflowId, 'valid-transitions'] });
      }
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
