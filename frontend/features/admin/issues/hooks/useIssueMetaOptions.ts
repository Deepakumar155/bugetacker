'use client';

import { useQuery } from '@tanstack/react-query';
import { getMasterDataOptions } from '@/api/configuration.api';
import {
  getProjectSprints,
  getProjectMilestones,
  getProjectModules,
} from '@/api/projects.api';
import { useProjectMetaOptions } from '@/features/admin/projects/hooks/useProjectMetaOptions';
import type { Sprint, Milestone, ProjectModule } from '@/features/admin/projects/types/projects.types';

export interface MasterOptionItem {
  id: string;
  category: string;
  code: string;
  display_name: string;
  color_hex?: string;
  is_active?: boolean;
}

export function useIssueMetaOptions(projectId?: string) {
  const projectMeta = useProjectMetaOptions();

  const issueTypesQuery = useQuery({
    queryKey: ['master-data', 'options', 'ISSUE_TYPE'],
    queryFn: async () => {
      const res = await getMasterDataOptions({ category: 'ISSUE_TYPE' });
      return (res as unknown as MasterOptionItem[]) ?? [];
    },
  });

  const prioritiesQuery = useQuery({
    queryKey: ['master-data', 'options', 'PRIORITY'],
    queryFn: async () => {
      const res = await getMasterDataOptions({ category: 'PRIORITY' });
      return (res as unknown as MasterOptionItem[]) ?? [];
    },
  });

  const severitiesQuery = useQuery({
    queryKey: ['master-data', 'options', 'SEVERITY'],
    queryFn: async () => {
      const res = await getMasterDataOptions({ category: 'SEVERITY' });
      return (res as unknown as MasterOptionItem[]) ?? [];
    },
  });

  const sprintsQuery = useQuery({
    queryKey: ['projects', projectId, 'sprints'],
    queryFn: async () => {
      if (!projectId) return [];
      const res = await getProjectSprints(projectId);
      return (res as unknown as Sprint[]) ?? [];
    },
    enabled: Boolean(projectId),
  });

  const milestonesQuery = useQuery({
    queryKey: ['projects', projectId, 'milestones'],
    queryFn: async () => {
      if (!projectId) return [];
      const res = await getProjectMilestones(projectId);
      return (res as unknown as Milestone[]) ?? [];
    },
    enabled: Boolean(projectId),
  });

  const modulesQuery = useQuery({
    queryKey: ['projects', projectId, 'modules'],
    queryFn: async () => {
      if (!projectId) return [];
      const res = await getProjectModules(projectId);
      return (res as unknown as ProjectModule[]) ?? [];
    },
    enabled: Boolean(projectId),
  });

  return {
    users: projectMeta.data?.users ?? [],
    issueTypes: issueTypesQuery.data ?? [],
    priorities: prioritiesQuery.data ?? [],
    severities: severitiesQuery.data ?? [],
    sprints: sprintsQuery.data ?? [],
    milestones: milestonesQuery.data ?? [],
    modules: modulesQuery.data ?? [],
    isLoading:
      projectMeta.isLoading ||
      issueTypesQuery.isLoading ||
      prioritiesQuery.isLoading,
  };
}
