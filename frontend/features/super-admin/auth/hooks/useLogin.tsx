'use client';

import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { superAdminLogin } from '@/api/auth.api';
import { getErrorMessage } from '@/lib/api-error';
import { ROUTES } from '@/lib/constants';

export function useLogin() {
  const router = useRouter();

  const mutation = useMutation({
    mutationFn: superAdminLogin,
    onSuccess: () => {
      router.replace(ROUTES.superAdmin.dashboard);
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