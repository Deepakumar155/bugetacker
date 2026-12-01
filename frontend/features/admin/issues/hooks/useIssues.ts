'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getIssues } from '@/api/issues.api';
import { queryKeys } from '@/lib/query-keys';
import type {
  Issue,
  IssueAssigneeItem,
  IssueCategory,
  IssueListParams,
  IssueTeamItem,
} from '../types/issues.types';

export function toIssue(r: Record<string, any>): Issue {
  return {
    id: String(r.id),
    title: r.title,
    issue_number: r.issue_key || (r.issue_number ? `#${r.issue_number}` : undefined),
    issue_key: r.issue_key,
    category: (r.issue_category || r.category || 'BUG') as IssueCategory,
    issue_category: r.issue_category,
    priority: r.priority_name || r.priority || 'Medium',
    priority_id: r.priority_id,
    priority_name: r.priority_name,
    priority_color: r.priority_color,
    issue_type_id: r.issue_type_id,
    issue_type_name: r.issue_type_name,
    severity: r.severity_name || r.severity,
    severity_id: r.severity_id,
    severity_name: r.severity_name,
    severity_color: r.severity_color,
    workflow_id: r.workflow_id ? String(r.workflow_id) : undefined,
    current_state_id: r.current_state_id ? String(r.current_state_id) : undefined,
    status_name: r.status_name || 'Open',
    status_color: r.status_color || '#3b82f6',
    status_category: r.status_category,
    project_id: r.project_id ? String(r.project_id) : undefined,
    project_name: r.project_name,
    sprint_id: r.sprint_id ? String(r.sprint_id) : undefined,
    sprint_name: r.sprint_name,
    milestone_id: r.milestone_id ? String(r.milestone_id) : undefined,
    milestone_name: r.milestone_name,
    project_module_id: r.project_module_id ? String(r.project_module_id) : undefined,
    module_name: r.module_name,
    assignee_id: r.assignee_id ? String(r.assignee_id) : undefined,
    assignee_name: r.assignee_name,
    assignees: Array.isArray(r.assignees) ? (r.assignees as IssueAssigneeItem[]) : [],
    teams: Array.isArray(r.teams) ? (r.teams as IssueTeamItem[]) : [],
    closed_at: r.closed_at ?? null,
    regression_flag: Boolean(r.regression_flag),
    reporter_id: r.reporter_id ? String(r.reporter_id) : undefined,
    reporter_name: r.reporter_name,
    description: r.description,
    steps_to_reproduce: r.steps_to_reproduce,
    expected_behavior: r.expected_behavior,
    actual_behavior: r.actual_behavior,
    environment: r.environment,
    estimated_hours: r.estimated_hours !== null && r.estimated_hours !== undefined ? Number(r.estimated_hours) : undefined,
    actual_hours: r.actual_hours !== null && r.actual_hours !== undefined ? Number(r.actual_hours) : undefined,
    due_date: r.due_date,
    sla_status: r.sla_status ?? null,
    sla_target_hours: r.sla_target_hours !== null && r.sla_target_hours !== undefined ? Number(r.sla_target_hours) : null,
    sla_due_at: r.sla_due_at ?? null,
    sla_remaining_hours: r.sla_remaining_hours !== null && r.sla_remaining_hours !== undefined ? Number(r.sla_remaining_hours) : null,
    sla_escalated_at: r.sla_escalated_at ?? null,
    sla_escalated_to: r.sla_escalated_to ?? null,
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

export function useIssues(params: IssueListParams, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.issues.list(params),
    queryFn: async () => {
      const data = (await getIssues(params as unknown as Record<string, unknown>)) as unknown;
      if (Array.isArray(data)) {
        return { items: data.map((x) => toIssue(x as Record<string, any>)), total: data.length };
      }
      const d = data as Record<string, unknown>;
      const rawItems = (d.items ?? d.data ?? []) as Record<string, any>[];
      const items = rawItems.map(toIssue);
      return { items, total: (d.total ?? d.total_count ?? items.length) as number };
    },
    placeholderData: keepPreviousData,
    enabled: options?.enabled ?? true,
  });
}
