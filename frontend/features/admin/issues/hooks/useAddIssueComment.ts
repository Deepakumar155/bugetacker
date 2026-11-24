'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { addIssueComment, updateIssueComment, deleteIssueComment } from '@/api/issues.api';
import { queryKeys } from '@/lib/query-keys';

export type AddIssueCommentInput = string | { comment_body: string; is_internal?: boolean };

export function useAddIssueComment(issueId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AddIssueCommentInput) => {
      const payload =
        typeof input === 'string'
          ? { comment_body: input, is_internal: false }
          : { comment_body: input.comment_body, is_internal: Boolean(input.is_internal) };
      return addIssueComment(issueId, payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.issues.comments(issueId) });
    },
  });
}

export function useUpdateIssueComment(issueId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ commentId, comment_body }: { commentId: string; comment_body: string }) =>
      updateIssueComment(issueId, commentId, { comment_body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.issues.comments(issueId) });
    },
  });
}

export function useDeleteIssueComment(issueId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (commentId: string) => deleteIssueComment(issueId, commentId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.issues.comments(issueId) });
    },
  });
}
