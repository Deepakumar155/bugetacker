import { api } from '@/lib/api';
import { ENDPOINTS } from './endpoints';

export async function getApprovalConfigs(entityType?: string) {
  const qs = entityType ? `?entity_type=${entityType}` : '';
  return api.get(`${ENDPOINTS.approvalConfigs.list}${qs}`);
}

export async function createApprovalConfig(data: Record<string, unknown>) {
  return api.post(ENDPOINTS.approvalConfigs.list, data);
}

export async function updateApprovalConfig(id: string, data: Record<string, unknown>) {
  return api.put(ENDPOINTS.approvalConfigs.detail(id), data);
}

export async function deleteApprovalConfig(id: string) {
  return api.delete(ENDPOINTS.approvalConfigs.detail(id));
}
