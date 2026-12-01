export type AuditLogMode = 'platform' | 'tenant';

export interface AuditLogItem {
  id: string;
  scope: 'platform' | 'tenant';
  actor_type: string;
  user_id?: string | null;
  tenant_id?: string | null;
  tenant_name?: string | null;
  username?: string | null;
  role?: string | null;
  category: string;
  action: string;
  severity: 'info' | 'warning' | 'critical' | string;
  status: 'success' | 'failure' | string;
  entity_type?: string | null;
  entity_id?: string | null;
  entity_name?: string | null;
  summary?: string | null;
  old_values?: Record<string, unknown> | null;
  new_values?: Record<string, unknown> | null;
  method?: string | null;
  endpoint?: string | null;
  ip_address?: string | null;
  user_agent?: string | null;
  status_code?: number | null;
  request_id?: string | null;
  created_at: string;
}

export interface AuditLogListParams {
  page: number;
  limit: number;
  scope?: string;
  tenant_id?: string;
  category?: string;
  severity?: string;
  status?: string;
  search?: string;
  date_from?: string;
  date_to?: string;
}

export interface AuditLogListResult {
  items: AuditLogItem[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface AuditLogCategoryCount {
  category: string;
  count: number;
}

export interface AuditLogStats {
  total_events: number;
  today_events: number;
  critical_events: number;
  failed_events: number;
  by_category: AuditLogCategoryCount[];
}
