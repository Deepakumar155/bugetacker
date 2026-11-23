'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createUser } from '@/api/users.api';
import { queryKeys } from '@/lib/query-keys';

export function useCreateUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createUser,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all }); // list + usage + dashboard count
      queryClient.invalidateQueries({ queryKey: ['roles', 'list'] });
    },
  });
}