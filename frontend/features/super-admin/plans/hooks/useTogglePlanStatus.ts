'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updatePlanStatus } from '@/api/plans.api';
import { queryKeys } from '@/lib/query-keys';

export function useTogglePlanStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => updatePlanStatus(id, isActive),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.plans.all }),
  });
}