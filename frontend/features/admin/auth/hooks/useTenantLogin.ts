'use client';

import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { tenantLogin } from '@/api/tenant-auth.api';
import { getErrorMessage } from '@/lib/api-error';
import { tenantRoute } from '@/lib/tenant-path';

export function useTenantLogin() {
  const router = useRouter();

  const mutation = useMutation({
    mutationFn: tenantLogin,
    onSuccess: ({ tenantSlug, mustResetPassword }) => {
      router.replace(tenantRoute(tenantSlug, mustResetPassword ? 'change-password' : 'dashboard'));
    },
  });

  return {
    login: mutation.mutate,
    isLoading: mutation.isPending,
    errorMessage: mutation.error ? getErrorMessage(mutation.error) : null,
    reset: mutation.reset,
  };
}