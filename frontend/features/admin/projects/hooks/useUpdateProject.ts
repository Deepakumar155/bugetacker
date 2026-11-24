'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateProject } from '@/api/projects.api';
import { queryKeys } from '@/lib/query-keys';
import type { UpdateProjectValues } from '../types/projects.types';

export interface UpdateProjectVariables {
  projectId: string;
  data: UpdateProjectValues | Record<string, unknown>;
}

export function useUpdateProject() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ projectId, data }: UpdateProjectVariables) => updateProject(projectId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.all });
    },
  });
}
