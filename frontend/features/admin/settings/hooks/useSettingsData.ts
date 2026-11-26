'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getEffectiveMasterDataOptions,
  createMasterDataOption,
  updateMasterDataOption,
  customizeMasterDataOption,
  toggleMasterDataOptionActive,
  deleteMasterDataOption,
  restoreMasterDataDefaults,
  getRawFieldDefinitions,
  createFieldDefinition,
  updateFieldDefinition,
  toggleFieldDefinitionActive,
  deleteFieldDefinition,
  getWorkflows,
  getWorkflowDefaults,
  getWorkflow,
  createWorkflow,
  cloneWorkflow,
  setDefaultWorkflow,
  updateWorkflow,
  deleteWorkflow,
  addWorkflowState,
  updateWorkflowState,
  deleteWorkflowState,
  addWorkflowTransition,
  updateWorkflowTransition,
  deleteWorkflowTransition,
  getNotificationRules,
  createNotificationRule,
  updateNotificationRule,
  deleteNotificationRule,
} from '@/api/configuration.api';
import { queryKeys } from '@/lib/query-keys';
import type {
  MasterDataOption,
  FieldDefinition,
  Workflow,
  WorkflowDefaultSummaryItem,
  NotificationRule,
} from '../types/settings.types';

export interface DeleteOptionResult {
  action: string;
  message: string;
  option_id: string;
}

export interface RestoreDefaultsResult {
  restored_count: number;
  message: string;
}

export interface DeleteFieldResult {
  action: string;
  message: string;
  field_id: string;
}

function invalidateMasterDataDependents(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: queryKeys.masterData.all });
  qc.invalidateQueries({ queryKey: queryKeys.issues.all });
  qc.invalidateQueries({ queryKey: queryKeys.testCases.all });
}

export function useMasterData(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: queryKeys.masterData.options(params ?? {}),
    queryFn: async () => {
      const data = await getEffectiveMasterDataOptions(params);
      if (Array.isArray(data)) return data as MasterDataOption[];
      const d = data as Record<string, unknown>;
      return (d.items ?? d.data ?? []) as MasterDataOption[];
    },
  });
}

export function useCreateMasterDataOption() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => createMasterDataOption(body),
    onSuccess: () => invalidateMasterDataDependents(qc),
  });
}

export function useUpdateMasterDataOption() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      updateMasterDataOption(id, body),
    onSuccess: () => invalidateMasterDataDependents(qc),
  });
}

export function useCustomizeMasterDataOption() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      customizeMasterDataOption(id, body) as Promise<MasterDataOption>,
    onSuccess: () => invalidateMasterDataDependents(qc),
  });
}

export function useToggleMasterDataOption() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => toggleMasterDataOptionActive(id),
    onSuccess: () => invalidateMasterDataDependents(qc),
  });
}

export function useDeleteMasterDataOption() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteMasterDataOption(id) as Promise<DeleteOptionResult>,
    onSuccess: () => invalidateMasterDataDependents(qc),
  });
}

export function useRestoreMasterDataDefaults() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (params?: Record<string, unknown>) =>
      restoreMasterDataDefaults(params) as Promise<RestoreDefaultsResult>,
    onSuccess: () => invalidateMasterDataDependents(qc),
  });
}

export function useFieldDefs(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: queryKeys.masterData.fieldDefs(params ?? {}),
    queryFn: async () => {
      const data = await getRawFieldDefinitions(params);
      if (Array.isArray(data)) return data as FieldDefinition[];
      const d = data as Record<string, unknown>;
      return (d.items ?? d.data ?? []) as FieldDefinition[];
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

export function useUpdateFieldDef() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      updateFieldDefinition(id, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.masterData.all });
    },
  });
}

export function useToggleFieldDef() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => toggleFieldDefinitionActive(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.masterData.all });
    },
  });
}

export function useDeleteFieldDef() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteFieldDefinition(id) as Promise<DeleteFieldResult>,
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
      if (Array.isArray(data)) return data as Workflow[];
      const d = data as Record<string, unknown>;
      return (d.items ?? d.data ?? []) as Workflow[];
    },
  });
}

export function useWorkflowDefaults(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: [...queryKeys.workflows.all, 'defaults', params ?? {}],
    queryFn: async () => {
      const data = await getWorkflowDefaults(params);
      return (Array.isArray(data) ? data : []) as WorkflowDefaultSummaryItem[];
    },
  });
}

export function useSetDefaultWorkflow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => setDefaultWorkflow(id) as Promise<Workflow>,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useWorkflowDetail(workflowId: string | null) {
  return useQuery({
    queryKey: queryKeys.workflows.detail(workflowId ?? ''),
    queryFn: () => getWorkflow(workflowId!) as Promise<Workflow>,
    enabled: Boolean(workflowId),
  });
}

export function useCreateWorkflow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => createWorkflow(body) as Promise<Workflow>,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useCloneWorkflow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body?: Record<string, unknown> }) =>
      cloneWorkflow(id, body ?? {}) as Promise<Workflow>,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useUpdateWorkflow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      updateWorkflow(id, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useDeleteWorkflow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteWorkflow(id),
    onSuccess: (_data, deletedId) => {
      qc.removeQueries({ queryKey: queryKeys.workflows.detail(deletedId) });
      qc.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useAddWorkflowState(workflowId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      addWorkflowState(workflowId, { ...body, workflow_id: workflowId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useUpdateWorkflowState() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ stateId, body }: { stateId: string; body: Record<string, unknown> }) =>
      updateWorkflowState(stateId, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useDeleteWorkflowState() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (stateId: string) => deleteWorkflowState(stateId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useAddWorkflowTransition(workflowId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      addWorkflowTransition(workflowId, { ...body, workflow_id: workflowId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useUpdateWorkflowTransition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ transitionId, body }: { transitionId: string; body: Record<string, unknown> }) =>
      updateWorkflowTransition(transitionId, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useDeleteWorkflowTransition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (transitionId: string) => deleteWorkflowTransition(transitionId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.workflows.all });
    },
  });
}

export function useNotificationRulesList(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: queryKeys.notificationRules.list(params ?? {}),
    queryFn: async () => {
      const data = await getNotificationRules(params);
      if (Array.isArray(data)) return data as NotificationRule[];
      const d = data as Record<string, unknown>;
      return (d.items ?? d.data ?? []) as NotificationRule[];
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

export function useUpdateNotificationRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      updateNotificationRule(id, body),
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
