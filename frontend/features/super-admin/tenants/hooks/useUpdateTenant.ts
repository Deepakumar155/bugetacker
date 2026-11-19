'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateTenant } from '@/api/tenants.api';
import { queryKeys } from '@/lib/query-keys';
import type { EditTenantValues } from '../schemas/edit-tenant.schema';

export function useUpdateTenant() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: EditTenantValues }) => updateTenant(id, values),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tenants.all }); // table + stats + dashboard
      queryClient.invalidateQueries({ queryKey: queryKeys.plans.all }); // plan-wise tenants count
    },
  });
}