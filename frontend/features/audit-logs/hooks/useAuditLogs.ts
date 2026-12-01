import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getAuditLogs, getAuditLogStats } from '@/api/audit-logs.api';
import type { AuditLogListParams, AuditLogMode } from '../types/audit-logs.types';

export function useAuditLogs(mode: AuditLogMode, params: AuditLogListParams) {
  return useQuery({
    queryKey: ['audit-logs', mode, params],
    queryFn: () => getAuditLogs(mode, params),
    placeholderData: keepPreviousData,
  });
}

export function useAuditLogStats(
  mode: AuditLogMode,
  filters?: { scope?: string; tenant_id?: string },
) {
  return useQuery({
    queryKey: ['audit-logs-stats', mode, filters],
    queryFn: () => getAuditLogStats(mode, filters),
  });
}
