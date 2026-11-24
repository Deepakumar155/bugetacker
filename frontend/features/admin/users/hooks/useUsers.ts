'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getUsers } from '@/api/users.api';
import { queryKeys } from '@/lib/query-keys';
import type { UserListParams } from '../types/users.types';

export function useUsers(params: UserListParams, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.users.list(params),
    queryFn: () => getUsers(params),
    placeholderData: keepPreviousData,
    enabled: options?.enabled ?? true,
  });
}