'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  deleteAttachment,
  listIssueAttachments,
  uploadIssueAttachment,
} from '@/api/attachments.api';
import { queryKeys } from '@/lib/query-keys';

export function useIssueAttachments(issueId?: string) {
  return useQuery({
    queryKey: queryKeys.attachments.list({ issue_id: issueId ?? '' }),
    queryFn: () => listIssueAttachments(issueId!),
    enabled: Boolean(issueId),
  });
}

export function useUploadIssueAttachment(issueId?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ file, targetIssueId }: { file: File; targetIssueId?: string }) =>
      uploadIssueAttachment(targetIssueId || issueId!, file),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.attachments.all });
    },
  });
}

export function useDeleteIssueAttachment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (attachmentId: string) => deleteAttachment(attachmentId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.attachments.all });
    },
  });
}
