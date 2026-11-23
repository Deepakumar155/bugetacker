'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createIssue } from '@/api/issues.api';
import { queryKeys } from '@/lib/query-keys';

export function useCreateIssue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => createIssue(body as Parameters<typeof createIssue>[0]),
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.issues.all }); },
  });
}
