'use client';

import { useQuery } from '@tanstack/react-query';
import { getProjectMetaOptions } from '@/api/projects.api';

export function useProjectMetaOptions() {
  return useQuery({
    queryKey: ['projects', 'meta', 'options'],
    queryFn: getProjectMetaOptions,
  });
}
