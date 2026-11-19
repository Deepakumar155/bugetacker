'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { tenantLogout } from '@/api/tenant-auth.api';
import { ROUTES } from '@/lib/constants';

export function useTenantLogout() {
  const router = useRouter();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: tenantLogout,
    onSettled: () => {
      queryClient.clear();
      router.replace(ROUTES.admin.login);
      router.refresh();
    },
  });
}