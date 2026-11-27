import { api } from '@/lib/api';
import { apiClient } from '@/lib/axios';
import { ENDPOINTS } from './endpoints';

export interface AttachmentItem {
  id: string;
  tenant_id: string;
  issue_id?: string | null;
  test_execution_result_id?: string | null;
  file_name: string;
  file_size_bytes: number;
  mime_type: string;
  s3_bucket: string;
  s3_key: string;
  sha256_hash: string;
  uploaded_by_user_id: string;
  created_at: string;
  download_url?: string | null;
}

export interface PaginatedAttachments {
  total: number;
  limit: number;
  offset: number;
  items: AttachmentItem[];
}

export async function listIssueAttachments(issueId: string): Promise<PaginatedAttachments> {
  return api.get<PaginatedAttachments>(ENDPOINTS.attachments.list, {
    params: { issue_id: issueId, limit: 100 },
  });
}

export async function uploadIssueAttachment(issueId: string, file: File): Promise<AttachmentItem> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('issue_id', issueId);
  const res = await apiClient.post<AttachmentItem>(ENDPOINTS.attachments.upload, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data;
}

export async function deleteAttachment(id: string): Promise<void> {
  return api.delete(ENDPOINTS.attachments.detail(id));
}

export async function fetchAttachmentBlobUrl(
  attachment: AttachmentItem,
  inline = false,
): Promise<{ url: string; isObjectUrl: boolean }> {
  if (attachment.s3_bucket === 'local' || attachment.download_url?.startsWith('/api/')) {
    const res = await apiClient.get<Blob>(ENDPOINTS.attachments.file(attachment.id), {
      params: inline ? { inline: true } : undefined,
      responseType: 'blob',
    });
    return { url: URL.createObjectURL(res.data), isObjectUrl: true };
  }
  return { url: attachment.download_url || '', isObjectUrl: false };
}
