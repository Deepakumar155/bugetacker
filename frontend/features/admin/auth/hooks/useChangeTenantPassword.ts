'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { changeTenantPassword } from '@/api/tenant-auth.api';
import { getErrorMessage } from '@/lib/api-error';
import { ROUTES } from '@/lib/constants';
import { queryKeys } from '@/lib/query-keys';
import { getTenantSlug } from '@/lib/token-storage';
import { tenantRoute } from '@/lib/tenant-path';
import type { TenantAdminUser } from '../types/auth.types';

export function useChangeTenantPassword() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: changeTenantPassword,
    onSuccess: async () => {
      queryClient.setQueryData<TenantAdminUser | undefined>(
        queryKeys.tenantAuth.me,
        (prev) => (prev ? { ...prev, mustResetPassword: false } : prev),
      );
      await queryClient.invalidateQueries({ queryKey: queryKeys.tenantAuth.me });
      const slug = getTenantSlug();
      router.replace(slug ? tenantRoute(slug, 'dashboard') : ROUTES.admin.login);
    },
  });

  return {
    changePassword: mutation.mutate,
    isLoading: mutation.isPending,
    errorMessage: mutation.error ? getErrorMessage(mutation.error) : null,
    reset: mutation.reset,
  };
}