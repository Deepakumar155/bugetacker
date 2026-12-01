import { api } from '@/lib/api';
import { apiClient } from '@/lib/axios';
import { ENDPOINTS } from './endpoints';
import type {
  AuditLogListParams,
  AuditLogListResult,
  AuditLogMode,
  AuditLogStats,
} from '@/features/audit-logs/types/audit-logs.types';

function cleanParams(params: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '' && v !== 'all') {
      out[k] = v;
    }
  }
  return out;
}

export async function getAuditLogs(
  mode: AuditLogMode,
  params: AuditLogListParams,
): Promise<AuditLogListResult> {
  const url =
    mode === 'platform'
      ? ENDPOINTS.auditLogs.platformList
      : ENDPOINTS.auditLogs.tenantList;

  const queryParams =
    mode === 'platform'
      ? cleanParams({ ...params })
      : cleanParams({
          page: params.page,
          limit: params.limit,
          category: params.category,
          severity: params.severity,
          status: params.status,
          search: params.search,
          date_from: params.date_from,
          date_to: params.date_to,
        });

  return api.get<AuditLogListResult>(url, { params: queryParams });
}

export async function getAuditLogStats(
  mode: AuditLogMode,
  filters?: { scope?: string; tenant_id?: string },
): Promise<AuditLogStats> {
  const url =
    mode === 'platform'
      ? ENDPOINTS.auditLogs.platformStats
      : ENDPOINTS.auditLogs.tenantStats;

  const queryParams =
    mode === 'platform' && filters
      ? cleanParams({ scope: filters.scope, tenant_id: filters.tenant_id })
      : undefined;

  return api.get<AuditLogStats>(url, { params: queryParams });
}

export async function exportAuditLogsCsv(
  mode: AuditLogMode,
  params: Omit<AuditLogListParams, 'page' | 'limit'>,
): Promise<void> {
  const url =
    mode === 'platform'
      ? ENDPOINTS.auditLogs.platformExport
      : ENDPOINTS.auditLogs.tenantExport;

  const queryParams =
    mode === 'platform'
      ? cleanParams({ ...params })
      : cleanParams({
          category: params.category,
          severity: params.severity,
          status: params.status,
          search: params.search,
          date_from: params.date_from,
          date_to: params.date_to,
        });

  const response = await apiClient.get(url, {
    params: queryParams,
    responseType: 'blob',
  });

  const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.download = mode === 'platform' ? 'platform_audit_logs.csv' : 'tenant_audit_logs.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(downloadUrl);
}
