'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getTimeLogs,
  getIssueTimeLogs,
  getTimesheetSummary,
  createTimeLog,
  updateTimeLog,
  deleteTimeLog,
  getTimesheets,
  getTimesheetDetail,
  generateTimesheet,
  submitTimesheet,
  approveTimesheet,
  rejectTimesheet,
  getPendingTimesheetApprovals,
  type TimeLogFilterParams,
  type TimesheetFilterParams,
} from '@/api/time-logs.api';
import type { TimeLog, TimesheetSummary, Timesheet } from '../types/timesheet.types';

export function useTimeLogs(params?: TimeLogFilterParams, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['timeLogs', 'list', params],
    queryFn: async () => {
      const res = await getTimeLogs(params);
      return (res as unknown as TimeLog[]) ?? [];
    },
    enabled: options?.enabled ?? true,
  });
}

export function useIssueTimeLogs(issueId: string | null, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['timeLogs', 'issue', issueId],
    queryFn: async () => {
      if (!issueId) return [];
      const res = await getIssueTimeLogs(issueId);
      return (res as unknown as TimeLog[]) ?? [];
    },
    enabled: Boolean(issueId) && (options?.enabled ?? true),
  });
}

export function useTimesheetSummary(
  params?: {
    start_date?: string;
    end_date?: string;
    project_id?: string;
    user_id?: string;
  },
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: ['timeLogs', 'summary', params],
    queryFn: async () => {
      const res = await getTimesheetSummary(params);
      return res as unknown as TimesheetSummary;
    },
    enabled: options?.enabled ?? true,
  });
}

export function useCreateTimeLog() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Parameters<typeof createTimeLog>[0]) => createTimeLog(data),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['timeLogs'] });
      queryClient.invalidateQueries({ queryKey: ['issues', vars.issue_id] });
      queryClient.invalidateQueries({ queryKey: ['issues'] });
    },
  });
}

export function useUpdateTimeLog() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof updateTimeLog>[1] }) =>
      updateTimeLog(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['timeLogs'] });
      queryClient.invalidateQueries({ queryKey: ['issues'] });
    },
  });
}

export function useDeleteTimeLog() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteTimeLog(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['timeLogs'] });
      queryClient.invalidateQueries({ queryKey: ['issues'] });
    },
  });
}

// ==================== Timesheet Hooks ====================

export function useTimesheets(params?: TimesheetFilterParams, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['timesheets', 'list', params],
    queryFn: async () => {
      const res = await getTimesheets(params);
      return (res as unknown as Timesheet[]) ?? [];
    },
    enabled: options?.enabled ?? true,
  });
}

export function useTimesheetDetail(id: string | null) {
  return useQuery({
    queryKey: ['timesheets', 'detail', id],
    queryFn: async () => {
      if (!id) return null;
      const res = await getTimesheetDetail(id);
      return res as unknown as Timesheet;
    },
    enabled: Boolean(id),
  });
}

export function usePendingTimesheetApprovals(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['timesheets', 'pendingApprovals'],
    queryFn: async () => {
      const res = await getPendingTimesheetApprovals();
      return (res as unknown as Timesheet[]) ?? [];
    },
    enabled: options?.enabled ?? true,
  });
}

export function useGenerateTimesheet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Parameters<typeof generateTimesheet>[0]) => generateTimesheet(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['timesheets'] });
      queryClient.invalidateQueries({ queryKey: ['timeLogs'] });
    },
  });
}

export function useSubmitTimesheet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data?: { notes?: string } }) =>
      submitTimesheet(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['timesheets'] });
      queryClient.invalidateQueries({ queryKey: ['timeLogs'] });
    },
  });
}

export function useApproveTimesheet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => approveTimesheet(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['timesheets'] });
      queryClient.invalidateQueries({ queryKey: ['timeLogs'] });
    },
  });
}

export function useRejectTimesheet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      rejectTimesheet(id, { reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['timesheets'] });
      queryClient.invalidateQueries({ queryKey: ['timeLogs'] });
    },
  });
}
