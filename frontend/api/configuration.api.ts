import { api } from '@/lib/api';
import { ENDPOINTS } from './endpoints';

// ---- Master Data Options ----

export async function getMasterDataOptions(params?: Record<string, unknown>) {
  return api.get(ENDPOINTS.masterData.options, { params });
}

export async function createMasterDataOption(body: Record<string, unknown>) {
  return api.post(ENDPOINTS.masterData.options, body);
}

export async function updateMasterDataOption(id: string, body: Record<string, unknown>) {
  return api.patch(ENDPOINTS.masterData.option(id), body);
}

export async function deleteMasterDataOption(id: string) {
  return api.delete(ENDPOINTS.masterData.option(id));
}

// ---- Field Definitions ----

export async function getFieldDefinitions(params?: Record<string, unknown>) {
  return api.get(ENDPOINTS.masterData.fieldDefs, { params });
}

export async function createFieldDefinition(body: Record<string, unknown>) {
  return api.post(ENDPOINTS.masterData.fieldDefs, body);
}

export async function updateFieldDefinition(id: string, body: Record<string, unknown>) {
  return api.patch(ENDPOINTS.masterData.fieldDef(id), body);
}

export async function deleteFieldDefinition(id: string) {
  return api.delete(ENDPOINTS.masterData.fieldDef(id));
}

// ---- Workflows ----

export async function getWorkflows(params?: Record<string, unknown>) {
  return api.get(ENDPOINTS.workflows.list, { params });
}

export async function createWorkflow(body: Record<string, unknown>) {
  return api.post(ENDPOINTS.workflows.list, body);
}

export async function getWorkflowStates(id: string) {
  return api.get(ENDPOINTS.workflows.states(id));
}

export async function addWorkflowState(id: string, body: Record<string, unknown>) {
  return api.post(ENDPOINTS.workflows.states(id), body);
}

export async function getWorkflowTransitions(id: string) {
  return api.get(ENDPOINTS.workflows.transitions(id));
}

export async function addWorkflowTransition(id: string, body: Record<string, unknown>) {
  return api.post(ENDPOINTS.workflows.transitions(id), body);
}

// ---- Notification Rules ----

export async function getNotificationRules(params?: Record<string, unknown>) {
  return api.get(ENDPOINTS.notificationRules.list, { params });
}

export async function createNotificationRule(body: Record<string, unknown>) {
  return api.post(ENDPOINTS.notificationRules.list, body);
}

export async function updateNotificationRule(id: string, body: Record<string, unknown>) {
  return api.patch(ENDPOINTS.notificationRules.detail(id), body);
}

export async function deleteNotificationRule(id: string) {
  return api.delete(ENDPOINTS.notificationRules.detail(id));
}
