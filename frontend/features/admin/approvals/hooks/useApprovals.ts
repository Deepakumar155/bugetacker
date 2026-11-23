'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getApprovalConfigs, createApprovalConfig, updateApprovalConfig, deleteApprovalConfig } from '@/api/approvals.api';
import type { ApprovalConfig } from '../types/approvals.types';

export function useApprovalConfigs(entityType?: string) {
  return useQuery({
    queryKey: ['approvalConfigs', entityType ?? 'all'],
    queryFn: async () => {
      const res = await getApprovalConfigs(entityType);
      return (res as unknown as ApprovalConfig[]) ?? [];
    },
  });
}

export function useCreateApprovalConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Record<string, unknown>) => createApprovalConfig(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['approvalConfigs'] }),
  });
}

export function useUpdateApprovalConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) => updateApprovalConfig(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['approvalConfigs'] }),
  });
}

export function useDeleteApprovalConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteApprovalConfig(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['approvalConfigs'] }),
  });
}
