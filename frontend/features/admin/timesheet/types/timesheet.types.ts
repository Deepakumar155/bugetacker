export interface TimeLog {
  id: string;
  tenant_id: string;
  project_id: string;
  project_name?: string | null;
  issue_id: string;
  issue_key?: string | null;
  issue_title?: string | null;
  issue_category?: string | null;
  user_id: string;
  user_name?: string | null;
  user_email?: string | null;
  spent_date: string;
  hours: number;
  activity_type: string;
  description?: string | null;
  timesheet_id?: string | null;
  timesheet_status?: string | null;
  created_at: string;
  updated_at: string;
}

export type TimesheetStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED';

export interface Timesheet {
  id: string;
  tenant_id: string;
  user_id: string;
  user_name?: string | null;
  user_email?: string | null;
  period_start: string;
  period_end: string;
  total_hours: number;
  status: TimesheetStatus;
  submitted_at?: string | null;
  approved_at?: string | null;
  approved_by_id?: string | null;
  approved_by_name?: string | null;
  approver_role_id?: string | null;
  approver_role_name?: string | null;
  rejection_reason?: string | null;
  notes?: string | null;
  entries_count?: number;
  time_logs?: TimeLog[];
  created_at: string;
  updated_at: string;
}

export interface TimesheetGenerateValues {
  period_start: string;
  period_end: string;
  user_id?: string;
  notes?: string;
  auto_submit?: boolean;
}

export interface TimesheetSummaryItem {
  name: string;
  id?: string | null;
  hours: number;
}

export interface TimesheetDayItem {
  date: string;
  hours: number;
}

export interface TimesheetSummary {
  total_hours: number;
  total_entries: number;
  by_user: TimesheetSummaryItem[];
  by_project: TimesheetSummaryItem[];
  by_activity: TimesheetSummaryItem[];
  by_day: TimesheetDayItem[];
}

export const ACTIVITY_TYPE_OPTIONS = [
  'Bug Fixing',
  'Investigation',
  'Testing',
  'Code Review',
  'Documentation',
  'Architecture & Design',
  'Meeting',
] as const;
