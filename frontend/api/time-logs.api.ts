import { api } from '@/lib/api';
import { ENDPOINTS } from './endpoints';

export interface TimeLogFilterParams {
  issue_id?: string;
  project_id?: string;
  user_id?: string;
  start_date?: string;
  end_date?: string;
  limit?: number;
  offset?: number;
}

export async function getTimeLogs(params?: TimeLogFilterParams) {
  const query = new URLSearchParams();
  if (params?.issue_id) query.set('issue_id', params.issue_id);
  if (params?.project_id) query.set('project_id', params.project_id);
  if (params?.user_id) query.set('user_id', params.user_id);
  if (params?.start_date) query.set('start_date', params.start_date);
  if (params?.end_date) query.set('end_date', params.end_date);
  if (params?.limit) query.set('limit', String(params.limit));
  if (params?.offset) query.set('offset', String(params.offset));

  const qs = query.toString() ? `?${query.toString()}` : '';
  return api.get(`${ENDPOINTS.timeLogs.list}${qs}`);
}

export async function getIssueTimeLogs(issueId: string) {
  return api.get(ENDPOINTS.timeLogs.issueLogs(issueId));
}

export async function getTimesheetSummary(params?: {
  start_date?: string;
  end_date?: string;
  project_id?: string;
  user_id?: string;
}) {
  const query = new URLSearchParams();
  if (params?.start_date) query.set('start_date', params.start_date);
  if (params?.end_date) query.set('end_date', params.end_date);
  if (params?.project_id) query.set('project_id', params.project_id);
  if (params?.user_id) query.set('user_id', params.user_id);

  const qs = query.toString() ? `?${query.toString()}` : '';
  return api.get(`${ENDPOINTS.timeLogs.summary}${qs}`);
}

export async function createTimeLog(data: {
  issue_id: string;
  spent_date?: string;
  hours: number;
  activity_type?: string;
  description?: string;
}) {
  return api.post(ENDPOINTS.timeLogs.list, data);
}

export async function updateTimeLog(
  id: string,
  data: {
    spent_date?: string;
    hours?: number;
    activity_type?: string;
    description?: string;
  }
) {
  return api.put(ENDPOINTS.timeLogs.detail(id), data);
}

export async function deleteTimeLog(id: string) {
  return api.delete(ENDPOINTS.timeLogs.detail(id));
}

// ==================== Timesheets API ====================

export interface TimesheetFilterParams {
  user_id?: string;
  status?: string;
  period_start?: string;
  period_end?: string;
  limit?: number;
  offset?: number;
}

export async function getTimesheets(params?: TimesheetFilterParams) {
  const query = new URLSearchParams();
  if (params?.user_id) query.set('user_id', params.user_id);
  if (params?.status) query.set('status', params.status);
  if (params?.period_start) query.set('period_start', params.period_start);
  if (params?.period_end) query.set('period_end', params.period_end);
  if (params?.limit) query.set('limit', String(params.limit));
  if (params?.offset) query.set('offset', String(params.offset));

  const qs = query.toString() ? `?${query.toString()}` : '';
  return api.get(`${ENDPOINTS.timesheets.list}${qs}`);
}

export async function getTimesheetDetail(id: string) {
  return api.get(ENDPOINTS.timesheets.detail(id));
}

export async function generateTimesheet(data: {
  period_start: string;
  period_end: string;
  user_id?: string;
  notes?: string;
  auto_submit?: boolean;
}) {
  return api.post(ENDPOINTS.timesheets.generate, data);
}

export async function submitTimesheet(id: string, data?: { notes?: string }) {
  return api.post(ENDPOINTS.timesheets.submit(id), data || {});
}

export async function approveTimesheet(id: string) {
  return api.post(ENDPOINTS.timesheets.approve(id), {});
}

export async function rejectTimesheet(id: string, data: { reason: string }) {
  return api.post(ENDPOINTS.timesheets.reject(id), data);
}

export async function getPendingTimesheetApprovals() {
  return api.get(ENDPOINTS.timesheets.pendingApprovals);
}
