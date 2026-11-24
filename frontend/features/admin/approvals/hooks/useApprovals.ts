'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getApprovalConfigs,
  createApprovalConfig,
  updateApprovalConfig,
  deleteApprovalConfig,
  getWorkflowApprovals,
  decideWorkflowApproval,
  cancelWorkflowApprovalBatch,
} from '@/api/approvals.api';
import { queryKeys } from '@/lib/query-keys';
import type { ApprovalConfig, WorkflowApprovalItem } from '../types/approvals.types';

export function useApprovalConfigs(entityType?: string, enabled = true) {
  return useQuery({
    queryKey: ['approvalConfigs', entityType ?? 'all'],
    queryFn: async () => {
      const res = await getApprovalConfigs(entityType);
      return (res as unknown as ApprovalConfig[]) ?? [];
    },
    enabled,
  });
}

export function useCreateApprovalConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Record<string, unknown>) => createApprovalConfig(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['approvalConfigs'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.issues.all });
    },
  });
}

export function useUpdateApprovalConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) => updateApprovalConfig(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['approvalConfigs'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.issues.all });
    },
  });
}

export function useDeleteApprovalConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteApprovalConfig(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['approvalConfigs'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.issues.all });
    },
  });
}

export function useWorkflowApprovals(statusFilter = 'PENDING') {
  return useQuery({
    queryKey: ['workflowApprovals', statusFilter],
    queryFn: async () => {
      const res = await getWorkflowApprovals(statusFilter);
      return (Array.isArray(res) ? res : []) as WorkflowApprovalItem[];
    },
  });
}

export function useDecideWorkflowApproval() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      approvalId,
      decision,
      decision_notes,
    }: {
      approvalId: string;
      decision: 'APPROVED' | 'REJECTED';
      decision_notes?: string;
    }) => decideWorkflowApproval(approvalId, { decision, decision_notes }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workflowApprovals'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.issues.all });
    },
  });
}

export function useCancelApprovalBatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (batchId: string) => cancelWorkflowApprovalBatch(batchId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workflowApprovals'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.issues.all });
    },
  });
}
