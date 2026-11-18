'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createTenant } from '@/api/tenants.api';
import { queryKeys } from '@/lib/query-keys';

export function useCreateTenant() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createTenant,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tenants.all }); // table + stats + dashboard
      queryClient.invalidateQueries({ queryKey: queryKeys.plans.all }); // plans table "n tenants"
    },
  });
}