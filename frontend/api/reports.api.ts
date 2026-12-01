import { api } from '@/lib/api';
import { apiClient } from '@/lib/axios';
import { ENDPOINTS } from './endpoints';

export type ReportSectionKey =
  | 'bugs_summary'
  | 'test_cases_summary'
  | 'test_execution'
  | 'sla_compliance'
  | 'timesheets'
  | 'projects_overview';

export type ReportComparisonKey =
  | 'bugs_created_vs_resolved'
  | 'test_pass_vs_fail'
  | 'sla_met_vs_breached'
  | 'estimated_vs_actual_hours'
  | 'bugs_vs_issues'
  | 'previous_period'
  | 'project_vs_project';

export type ReportFrequency = 'MANUAL' | 'DAILY' | 'WEEKLY' | 'MONTHLY';
export type ReportRecipientType = 'NONE' | 'USER' | 'ROLE';

export interface ReportConfigItem {
  id: string;
  tenant_id: string;
  created_by_user_id: string;
  name: string;
  description?: string | null;
  project_ids: string[];
  included_sections: ReportSectionKey[];
  comparisons: ReportComparisonKey[];
  date_range_days?: number | null;
  frequency: ReportFrequency;
  schedule_day?: number | null;
  schedule_time: string;
  recipient_type: ReportRecipientType;
  recipient_user_id?: string | null;
  recipient_role_id?: string | null;
  recipient_label?: string | null;
  is_active: boolean;
  last_generated_at?: string | null;
  next_run_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReportConfigPayload {
  name: string;
  description?: string;
  project_ids: string[];
  included_sections: ReportSectionKey[];
  comparisons: ReportComparisonKey[];
  date_range_days?: number | null;
  frequency: ReportFrequency;
  schedule_day?: number | null;
  schedule_time: string;
  recipient_type: ReportRecipientType;
  recipient_user_id?: string | null;
  recipient_role_id?: string | null;
  is_active: boolean;
}

export interface ComparisonMetricItem {
  key: string;
  title: string;
  left_label: string;
  left_value: number;
  right_label: string;
  right_value: number;
  unit: string;
}

export interface PreviousPeriodItem {
  metric: string;
  current: number;
  previous: number;
}

export interface ProjectComparisonItem {
  project_id: string;
  project_name: string;
  bugs_total: number;
  bugs_closed: number;
  test_cases: number;
  pass_rate_pct: number;
  sla_breached: number;
  logged_hours: number;
}

export interface GeneratedReportSnapshot {
  tenant_name: string;
  report_name: string;
  description?: string | null;
  date_range_label: string;
  generated_at: string;
  sections: Record<string, Record<string, unknown>>;
  comparisons: ComparisonMetricItem[];
  previous_period?: PreviousPeriodItem[] | null;
  project_vs_project?: ProjectComparisonItem[] | null;
}

export interface GeneratedReportSummary {
  id: string;
  tenant_id: string;
  report_config_id: string;
  report_name: string;
  trigger_type: string;
  generated_by_user_id?: string | null;
  emailed_to: string[];
  generated_at: string;
  included_sections: string[];
  comparisons: string[];
}

export interface GeneratedReportDetail extends GeneratedReportSummary {
  snapshot_data: GeneratedReportSnapshot;
}

export async function listReportConfigs(): Promise<ReportConfigItem[]> {
  return api.get<ReportConfigItem[]>(ENDPOINTS.reports.configs);
}

export async function createReportConfig(body: ReportConfigPayload): Promise<ReportConfigItem> {
  return api.post<ReportConfigItem>(ENDPOINTS.reports.configs, body);
}

export async function updateReportConfig(id: string, body: Partial<ReportConfigPayload>): Promise<ReportConfigItem> {
  return api.put<ReportConfigItem>(ENDPOINTS.reports.configDetail(id), body);
}

export async function deleteReportConfig(id: string): Promise<void> {
  return api.delete(ENDPOINTS.reports.configDetail(id));
}

export async function generateReportNow(configId: string): Promise<GeneratedReportDetail> {
  return api.post<GeneratedReportDetail>(ENDPOINTS.reports.generate(configId), {});
}

export async function listGeneratedReports(limit = 50): Promise<GeneratedReportSummary[]> {
  return api.get<GeneratedReportSummary[]>(ENDPOINTS.reports.generated, { params: { limit } });
}

export async function getGeneratedReport(id: string): Promise<GeneratedReportDetail> {
  return api.get<GeneratedReportDetail>(ENDPOINTS.reports.generatedDetail(id));
}

export async function deleteGeneratedReport(id: string): Promise<void> {
  return api.delete(ENDPOINTS.reports.generatedDetail(id));
}

export async function downloadReportPdf(generatedId: string, filename: string): Promise<void> {
  const res = await apiClient.get<Blob>(ENDPOINTS.reports.exportPdf(generatedId), {
    params: { format: 'pdf' },
    responseType: 'blob',
  });
  const blobUrl = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}
