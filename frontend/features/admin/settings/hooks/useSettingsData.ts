'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getMasterDataOptions,
  createMasterDataOption,
  updateMasterDataOption,
  deleteMasterDataOption,
  getFieldDefinitions,
  createFieldDefinition,
  updateFieldDefinition,
  deleteFieldDefinition,
  getWorkflows,
  createWorkflow,
  getWorkflowStates,
  addWorkflowState,
  getWorkflowTransitions,
  addWorkflowTransition,
  getNotificationRules,
  createNotificationRule,
  deleteNotificationRule,
} from '@/api/configuration.api';
import { queryKeys } from '@/lib/query-keys';

export function useMasterData(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: queryKeys.masterData.options(params ?? {}),
    queryFn: async () => {
      const data = await getMasterDataOptions(params);
      if (Array.isArray(data)) return data;
      const d = data as Record<string, unknown>;
      return (d.items ?? d.data ?? []) as unknown[];
    },
  });
}

export function useCreateMasterDataOption() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => createMasterDataOption(body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.masterData.all });
    },
  });
}

export function useFieldDefs(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: queryKeys.masterData.fieldDefs(params ?? {}),
    queryFn: async () => {
      const data = await getFieldDefinitions(params);
      if (Array.isArray(data)) return data;
      const d = data as Record<string, unknown>;
      return (d.items ?? d.data ?? []) as unknown[];
    },
  });
}

export function useCreateFieldDef() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => createFieldDefinition(body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.masterData.all });
    },
  });
}

export function useWorkflowsList(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: queryKeys.workflows.list(params ?? {}),
    queryFn: async () => {
      const data = await getWorkflows(params);
      if (Array.isArray(data)) return data;
      const d = data as Record<string, unknown>;
      return (d.items ?? d.data ?? []) as unknown[];
    },
  });
}

export function useWorkflowStatesList(workflowId: string | null) {
  return useQuery({
    queryKey: queryKeys.workflows.states(workflowId ?? ''),
    queryFn: async () => {
      const data = await getWorkflowStates(workflowId!);
      if (Array.isArray(data)) return data;
      const d = data as Record<string, unknown>;
      return (d.items ?? d.data ?? []) as unknown[];
    },
    enabled: !!workflowId,
  });
}

export function useCreateWorkflow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => createWorkflow(body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useAddWorkflowState(workflowId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => addWorkflowState(workflowId, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.workflows.states(workflowId) });
    },
  });
}

export function useNotificationRulesList(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: queryKeys.notificationRules.list(params ?? {}),
    queryFn: async () => {
      const data = await getNotificationRules(params);
      if (Array.isArray(data)) return data;
      const d = data as Record<string, unknown>;
      return (d.items ?? d.data ?? []) as unknown[];
    },
  });
}

export function useCreateNotificationRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => createNotificationRule(body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.notificationRules.all });
    },
  });
}

export function useDeleteNotificationRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteNotificationRule(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.notificationRules.all });
    },
  });
}
