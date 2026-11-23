'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { addIssueComment } from '@/api/issues.api';
import { queryKeys } from '@/lib/query-keys';

export function useAddIssueComment(issueId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (content: string) => addIssueComment(issueId, { content }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.issues.comments(issueId) });
    },
  });
}
