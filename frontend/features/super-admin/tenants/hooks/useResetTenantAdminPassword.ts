'use client';

import { useMutation } from '@tanstack/react-query';
import { resetTenantAdminPassword } from '@/api/tenants.api';
import type { ResetPasswordValues } from '../schemas/reset-password.schema';

export function useResetTenantAdminPassword() {
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: ResetPasswordValues }) =>
      resetTenantAdminPassword(id, values),
  });
}