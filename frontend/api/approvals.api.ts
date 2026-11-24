import { api } from '@/lib/api';
import { ENDPOINTS } from './endpoints';

export async function getApprovalConfigs(entityType?: string) {
  const qs = entityType ? `?entity_type=${entityType}` : '';
  return api.get(`${ENDPOINTS.approvalConfigs.list}${qs}`);
}

export async function createApprovalConfig(data: Record<string, unknown>) {
  return api.post<unknown>(ENDPOINTS.approvalConfigs.list, data);
}

export async function updateApprovalConfig(id: string, data: Record<string, unknown>) {
  return api.put<unknown>(ENDPOINTS.approvalConfigs.detail(id), data);
}

export async function deleteApprovalConfig(id: string) {
  return api.delete<unknown>(ENDPOINTS.approvalConfigs.detail(id));
}

export async function getWorkflowApprovals(statusFilter = 'PENDING') {
  return api.get(ENDPOINTS.workflows.approvals, {
    params: { status_filter: statusFilter },
  });
}

export async function decideWorkflowApproval(
  approvalId: string,
  body: { decision: 'APPROVED' | 'REJECTED'; decision_notes?: string },
) {
  return api.post<unknown>(ENDPOINTS.workflows.approvalDecision(approvalId), body);
}

export async function cancelWorkflowApprovalBatch(batchId: string) {
  return api.post<unknown>(ENDPOINTS.workflows.cancelApprovalBatch(batchId));
}
