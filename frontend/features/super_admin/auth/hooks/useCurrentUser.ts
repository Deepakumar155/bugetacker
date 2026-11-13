'use client';

import { useQuery } from '@tanstack/react-query';
import { getMe } from '@/api/auth.api';
import { queryKeys } from '@/lib/query-keys';

export function useCurrentUser() {
  return useQuery({ queryKey: queryKeys.auth.me, queryFn: getMe, retry: false });
}