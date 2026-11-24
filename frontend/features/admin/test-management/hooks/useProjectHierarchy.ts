'use client';

import { useQuery } from '@tanstack/react-query';
import {
  getProjectSprints,
  getProjectMilestones,
  getProjectModules,
} from '@/api/projects.api';
import type {
  Sprint,
  Milestone,
  ProjectModule,
} from '@/features/admin/projects/types/projects.types';

export function isWaterfallMethodology(methodologyName?: string | null): boolean {
  const lower = (methodologyName ?? '').toLowerCase();
  return (
    lower.includes('waterfall') ||
    lower.includes('milestone') ||
    lower.includes('phase')
  );
}

export function useProjectHierarchy(
  projectId?: string,
  options?: { enabled?: boolean },
) {
  const isEnabled = Boolean(projectId) && (options?.enabled ?? true);

  const sprintsQuery = useQuery({
    queryKey: ['projects', projectId, 'sprints'],
    queryFn: async () => {
      if (!projectId) return [];
      const res = await getProjectSprints(projectId);
      return (res as unknown as Sprint[]) ?? [];
    },
    enabled: isEnabled,
  });

  const milestonesQuery = useQuery({
    queryKey: ['projects', projectId, 'milestones'],
    queryFn: async () => {
      if (!projectId) return [];
      const res = await getProjectMilestones(projectId);
      return (res as unknown as Milestone[]) ?? [];
    },
    enabled: isEnabled,
  });

  const modulesQuery = useQuery({
    queryKey: ['projects', projectId, 'modules'],
    queryFn: async () => {
      if (!projectId) return [];
      const res = await getProjectModules(projectId);
      return (res as unknown as ProjectModule[]) ?? [];
    },
    enabled: isEnabled,
  });

  return {
    sprints: sprintsQuery.data ?? [],
    milestones: milestonesQuery.data ?? [],
    modules: modulesQuery.data ?? [],
    isLoading:
      sprintsQuery.isLoading ||
      milestonesQuery.isLoading ||
      modulesQuery.isLoading,
  };
}
