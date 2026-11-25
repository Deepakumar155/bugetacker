'use client';

import { useQuery } from '@tanstack/react-query';
import { getProject } from '@/api/projects.api';

export function useProject(projectId: string | null) {
  return useQuery({
    queryKey: ['projects', 'detail', projectId ?? ''] as const,
    queryFn: () => getProject(projectId!),
    enabled: Boolean(projectId),
  });
}
