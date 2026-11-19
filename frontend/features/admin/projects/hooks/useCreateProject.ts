'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createProject } from '@/api/projects.api';
import { queryKeys } from '@/lib/query-keys';

export function useCreateProject() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createProject,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.all }); // table + dashboard count
    },
  });
}