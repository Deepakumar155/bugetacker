'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateUserStatus } from '@/api/users.api';
import { queryKeys } from '@/lib/query-keys';

export function useToggleUserStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => updateUserStatus(id, isActive),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
    },
  });
}