import { api } from '@/lib/api';
import { ENDPOINTS } from './endpoints';

// ---- Master Data Options ----

export async function getMasterDataOptions(params?: Record<string, unknown>) {
  return api.get(ENDPOINTS.masterData.options, { params });
}

export async function getRawMasterDataOptions(params?: Record<string, unknown>) {
  return api.get(ENDPOINTS.masterData.optionsRaw, { params });
}

export async function getEffectiveMasterDataOptions(params?: Record<string, unknown>) {
  return api.get(ENDPOINTS.masterData.optionsEffective, { params });
}

export async function createMasterDataOption(body: Record<string, unknown>) {
  return api.post<unknown>(ENDPOINTS.masterData.options, body);
}

export async function updateMasterDataOption(id: string, body: Record<string, unknown>) {
  return api.put<unknown>(ENDPOINTS.masterData.option(id), body);
}

export async function customizeMasterDataOption(id: string, body: Record<string, unknown>) {
  return api.put<unknown>(ENDPOINTS.masterData.optionCustomize(id), body);
}

export async function toggleMasterDataOptionActive(id: string) {
  return api.patch<unknown>(ENDPOINTS.masterData.optionToggleActive(id));
}

export async function deleteMasterDataOption(id: string) {
  return api.delete<unknown>(ENDPOINTS.masterData.option(id));
}

export async function restoreMasterDataDefaults(params?: Record<string, unknown>) {
  return api.post<unknown>(ENDPOINTS.masterData.optionsRestoreDefaults, undefined, { params });
}

// ---- Field Definitions ----

export async function getFieldDefinitions(params?: Record<string, unknown>) {
  return api.get(ENDPOINTS.masterData.fieldDefs, { params });
}

export async function getRawFieldDefinitions(params?: Record<string, unknown>) {
  return api.get(ENDPOINTS.masterData.fieldDefsRaw, { params });
}

export async function createFieldDefinition(body: Record<string, unknown>) {
  return api.post<unknown>(ENDPOINTS.masterData.fieldDefs, body);
}

export async function updateFieldDefinition(id: string, body: Record<string, unknown>) {
  return api.put<unknown>(ENDPOINTS.masterData.fieldDef(id), body);
}

export async function toggleFieldDefinitionActive(id: string) {
  return api.patch<unknown>(ENDPOINTS.masterData.fieldDefToggleActive(id));
}

export async function deleteFieldDefinition(id: string) {
  return api.delete<unknown>(ENDPOINTS.masterData.fieldDef(id));
}

// ---- Workflows ----

export async function getWorkflows(params?: Record<string, unknown>) {
  return api.get(ENDPOINTS.workflows.list, { params });
}

export async function getWorkflowDefaults(params?: Record<string, unknown>) {
  return api.get(ENDPOINTS.workflows.defaults, { params });
}

export async function getWorkflow(id: string) {
  return api.get(ENDPOINTS.workflows.detail(id));
}

export async function getValidWorkflowTransitions(workflowId: string, fromStateId: string) {
  return api.get(ENDPOINTS.workflows.validTransitions(workflowId), {
    params: { from_state_id: fromStateId },
  });
}

export async function createWorkflow(body: Record<string, unknown>) {
  return api.post<unknown>(ENDPOINTS.workflows.list, body);
}

export async function cloneWorkflow(id: string, body: Record<string, unknown> = {}) {
  return api.post<unknown>(ENDPOINTS.workflows.clone(id), body);
}

export async function setDefaultWorkflow(id: string) {
  return api.post<unknown>(ENDPOINTS.workflows.setDefault(id));
}

export async function updateWorkflow(id: string, body: Record<string, unknown>) {
  return api.put<unknown>(ENDPOINTS.workflows.detail(id), body);
}

export async function deleteWorkflow(id: string) {
  return api.delete(ENDPOINTS.workflows.detail(id));
}

export async function addWorkflowState(id: string, body: Record<string, unknown>) {
  return api.post<unknown>(ENDPOINTS.workflows.states(id), body);
}

export async function updateWorkflowState(stateId: string, body: Record<string, unknown>) {
  return api.put<unknown>(ENDPOINTS.workflows.stateDetail(stateId), body);
}

export async function deleteWorkflowState(stateId: string) {
  return api.delete(ENDPOINTS.workflows.stateDetail(stateId));
}

export async function addWorkflowTransition(id: string, body: Record<string, unknown>) {
  return api.post<unknown>(ENDPOINTS.workflows.transitions(id), body);
}

export async function updateWorkflowTransition(transitionId: string, body: Record<string, unknown>) {
  return api.put<unknown>(ENDPOINTS.workflows.transitionDetail(transitionId), body);
}

export async function deleteWorkflowTransition(transitionId: string) {
  return api.delete(ENDPOINTS.workflows.transitionDetail(transitionId));
}

// ---- Notification Rules ----

export async function getNotificationRules(params?: Record<string, unknown>) {
  return api.get(ENDPOINTS.notificationRules.list, { params });
}

export async function createNotificationRule(body: Record<string, unknown>) {
  return api.post<unknown>(ENDPOINTS.notificationRules.list, body);
}

export async function updateNotificationRule(id: string, body: Record<string, unknown>) {
  return api.put<unknown>(ENDPOINTS.notificationRules.detail(id), body);
}

export async function deleteNotificationRule(id: string) {
  return api.delete(ENDPOINTS.notificationRules.detail(id));
}
