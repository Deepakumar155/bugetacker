'use client';

import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { unifiedLogin } from '@/api/unified-auth.api';
import { getErrorMessage } from '@/lib/api-error';
import { ROUTES } from '@/lib/constants';
import { tenantRoute } from '@/lib/tenant-path';

export function useUnifiedLogin() {
  const router = useRouter();

  const mutation = useMutation({
    mutationFn: unifiedLogin,
    onSuccess: (result) => {
      if (result.portal === 'superAdmin') {
        router.replace(ROUTES.superAdmin.dashboard);
      } else {
        router.replace(
          tenantRoute(result.tenantSlug, result.mustResetPassword ? 'change-password' : 'dashboard'),
        );
      }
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
