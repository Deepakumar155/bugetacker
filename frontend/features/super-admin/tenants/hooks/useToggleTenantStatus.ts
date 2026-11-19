'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateTenantStatus } from '@/api/tenants.api';
import { queryKeys } from '@/lib/query-keys';

export function useToggleTenantStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => updateTenantStatus(id, isActive),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.tenants.all }),
  });
}