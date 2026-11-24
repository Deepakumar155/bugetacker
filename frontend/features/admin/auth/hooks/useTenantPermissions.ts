'use client';

import { useCallback } from 'react';
import { hasAnyPermission, hasPermission, isAdminUser } from '@/lib/permissions';
import { useTenantCurrentUser } from './useTenantCurrentUser';

export function useTenantPermissions() {
  const { data: user, isLoading } = useTenantCurrentUser();
  const isAdmin = isAdminUser(user);

  const can = useCallback(
    (perm: string) => hasPermission(user, perm),
    [user],
  );

  const canAny = useCallback(
    (perms?: readonly string[]) => hasAnyPermission(user, perms),
    [user],
  );

  return {
    user,
    isLoading,
    isAdmin,
    can,
    canAny,
  };
}
