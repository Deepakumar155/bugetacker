'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getIssues } from '@/api/issues.api';
import { queryKeys } from '@/lib/query-keys';
import type { Issue, IssueCategory, IssueListParams } from '../types/issues.types';

function toIssue(r: Record<string, any>): Issue {
  return {
    id: String(r.id),
    title: r.title,
    issue_number: r.issue_key || (r.issue_number ? `#${r.issue_number}` : undefined),
    issue_key: r.issue_key,
    category: (r.issue_category || r.category || 'BUG') as IssueCategory,
    issue_category: r.issue_category,
    priority: r.priority_name ? r.priority_name.toLowerCase() : (r.priority || 'medium'),
    priority_id: r.priority_id,
    priority_name: r.priority_name,
    issue_type_id: r.issue_type_id,
    issue_type_name: r.issue_type_name,
    severity: r.severity_name ? r.severity_name.toLowerCase() : r.severity,
    severity_id: r.severity_id,
    severity_name: r.severity_name,
    status_name: r.status_name || 'Open',
    status_color: r.status_color || '#3b82f6',
    project_id: r.project_id,
    project_name: r.project_name,
    sprint_id: r.sprint_id,
    sprint_name: r.sprint_name,
    milestone_id: r.milestone_id,
    milestone_name: r.milestone_name,
    project_module_id: r.project_module_id,
    module_name: r.module_name,
    assignee_id: r.assignee_id,
    assignee_name: r.assignee_name,
    reporter_id: r.reporter_id,
    reporter_name: r.reporter_name,
    description: r.description,
    steps_to_reproduce: r.steps_to_reproduce,
    expected_behavior: r.expected_behavior,
    actual_behavior: r.actual_behavior,
    environment: r.environment,
    estimated_hours: r.estimated_hours,
    actual_hours: r.actual_hours,
    due_date: r.due_date,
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
