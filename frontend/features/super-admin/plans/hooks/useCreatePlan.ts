'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createPlan } from '@/api/plans.api';
import { queryKeys } from '@/lib/query-keys';

export function useCreatePlan() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createPlan,
    // plans table + tenant create modal dropdown rendum refresh aagum
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.plans.all }),
  });
}