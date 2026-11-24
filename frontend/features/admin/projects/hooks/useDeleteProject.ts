'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteProject } from '@/api/projects.api';
import { queryKeys } from '@/lib/query-keys';

export function useDeleteProject() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (projectId: string) => deleteProject(projectId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.all });
    },
  });
}
