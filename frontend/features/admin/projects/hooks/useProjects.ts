'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getProjects } from '@/api/projects.api';
import { queryKeys } from '@/lib/query-keys';
import type { ProjectListParams } from '../types/projects.types';

export function useProjects(params: ProjectListParams, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.projects.list(params),
    queryFn: () => getProjects(params),
    placeholderData: keepPreviousData,
    enabled: options?.enabled ?? true,
  });
}