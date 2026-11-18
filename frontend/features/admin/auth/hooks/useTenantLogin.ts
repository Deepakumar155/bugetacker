'use client';

import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { tenantLogin } from '@/api/tenant-auth.api';
import { getErrorMessage } from '@/lib/axios';
import { ROUTES } from '@/lib/constants';

export function useTenantLogin() {
  const router = useRouter();

  const mutation = useMutation({
    mutationFn: tenantLogin,
    onSuccess: () => {
      router.replace(ROUTES.admin.dashboard);
      router.refresh();
    },
  });

  return {
    login: mutation.mutate,
    isLoading: mutation.isPending,
    errorMessage: mutation.error ? getErrorMessage(mutation.error) : null,
    reset: mutation.reset,
  };
}