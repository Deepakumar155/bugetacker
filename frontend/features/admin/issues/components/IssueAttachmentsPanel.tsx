'use client';

import { useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import CloseIcon from '@mui/icons-material/Close';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import {
  fetchAttachmentBlobUrl,
  type AttachmentItem,
} from '@/api/attachments.api';
import {
  useDeleteIssueAttachment,
  useIssueAttachments,
  useUploadIssueAttachment,
} from '../hooks/useIssueAttachments';

export const MAX_ATTACHMENT_BYTES = 26214400; // 25 MB

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function AttachmentThumbnail({ attachment }: { attachment: AttachmentItem }) {
  const [src, setSrc] = useState<string | null>(null);
  const isImage = attachment.mime_type.startsWith('image/');

  useEffect(() => {
    if (!isImage) return;
    let active = true;
    let objectUrlToRevoke: string | null = null;
    fetchAttachmentBlobUrl(attachment, true)
      .then(({ url, isObjectUrl }) => {
        if (!active) {
          if (isObjectUrl && url) URL.revokeObjectURL(url);
          return;
        }
        if (isObjectUrl) objectUrlToRevoke = url;
        setSrc(url);
      })
      .catch(() => {
        if (active) setSrc(null);
      });
    return () => {
      active = false;
      if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
    };
  }, [attachment, isImage]);

  if (isImage && src) {
    return (
      <Box
        component="img"
        src={src}
        alt={attachment.file_name}
        sx={{
          width: 44,
          height: 44,
          borderRadius: 1,
          objectFit: 'cover',
          border: '1px solid',
          borderColor: 'divider',
          flexShrink: 0,
        }}
      />
    );
  }

  return (
    <Box
      sx={{
        width: 44,
        height: 44,
        borderRadius: 1,
        bgcolor: 'action.hover',
        border: '1px solid',
        borderColor: 'divider',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <InsertDriveFileOutlinedIcon sx={{ fontSize: 22, color: 'text.secondary' }} />
    </Box>
  );
}

interface Props {
  issueId: string;
  canUpload?: boolean;
  canDelete?: boolean;
  currentUserId?: string;
}

export default function IssueAttachmentsPanel({
  issueId,
  canUpload = true,
  canDelete = false,
  currentUserId,
}: Props) {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { data, isLoading } = useIssueAttachments(issueId);
  const uploadMutation = useUploadIssueAttachment(issueId);
  const deleteMutation = useDeleteIssueAttachment();

  const [dragOver, setDragOver] = useState(false);
  const [previewItem, setPreviewItem] = useState<{ attachment: AttachmentItem; url: string; isObjectUrl: boolean } | null>(null);

  const items = data?.items ?? [];

  const handleFiles = async (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    for (const file of fileArray) {
      if (file.size <= 0 || file.size > MAX_ATTACHMENT_BYTES) {
        toast.error(`"${file.name}" exceeds the 25 MB limit.`);
        continue;
      }
      try {
        await uploadMutation.mutateAsync({ file, targetIssueId: issueId });
        toast.success(`Uploaded "${file.name}"`);
      } catch (err) {
        toast.error(getErrorMessage(err));
      }
    }
  };

  const handleDownload = async (attachment: AttachmentItem) => {
    try {
      const { url, isObjectUrl } = await fetchAttachmentBlobUrl(attachment, false);
      const a = document.createElement('a');
      a.href = url;
      a.download = attachment.file_name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (isObjectUrl) setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handlePreview = async (attachment: AttachmentItem) => {
    try {
      const { url, isObjectUrl } = await fetchAttachmentBlobUrl(attachment, true);
      setPreviewItem({ attachment, url, isObjectUrl });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const closePreview = () => {
    if (previewItem?.isObjectUrl && previewItem.url) {
      URL.revokeObjectURL(previewItem.url);
    }
    setPreviewItem(null);
  };

  const handleDelete = async (attachment: AttachmentItem) => {
    try {
      await deleteMutation.mutateAsync(attachment.id);
      toast.success(`Deleted "${attachment.file_name}"`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {canUpload && (
        <Box
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (e.dataTransfer.files?.length) {
              handleFiles(e.dataTransfer.files);
            }
          }}
          sx={{
            p: 2,
            borderRadius: '10px',
            border: '1.5px dashed',
            borderColor: dragOver ? 'primary.main' : 'divider',
            bgcolor: dragOver ? 'action.selected' : 'action.hover',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 2,
            flexWrap: 'wrap',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
            <CloudUploadOutlinedIcon sx={{ fontSize: 22, color: 'primary.main' }} />
            <Box>
              <Typography sx={{ fontSize: 13, fontWeight: 600 }}>
                Attach screenshots, logs, or documents
              </Typography>
              <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>
                Drag & drop files here or browse (max 25 MB per file)
              </Typography>
            </Box>
          </Box>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files?.length) {
                handleFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <Button
            variant="outlined"
            size="small"
            startIcon={uploadMutation.isPending ? <CircularProgress size={14} /> : <AttachFileIcon />}
            disabled={uploadMutation.isPending}
            onClick={() => fileInputRef.current?.click()}
            sx={{ textTransform: 'none', fontWeight: 600 }}
          >
            {uploadMutation.isPending ? 'Uploading...' : 'Add File'}
          </Button>
        </Box>
      )}

      {isLoading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
          <CircularProgress size={24} />
        </Box>
      ) : items.length === 0 ? (
        <Box sx={{ textAlign: 'center', py: 4 }}>
          <AttachFileIcon sx={{ fontSize: 32, color: 'text.disabled', mb: 1 }} />
          <Typography sx={{ fontSize: 13.5, color: 'text.secondary' }}>
            No attachments yet.
          </Typography>
        </Box>
      ) : (
        <Box sx={{ display: 'grid', gap: 1.25 }}>
          {items.map((att) => {
            const isImage = att.mime_type.startsWith('image/');
            const allowDelete = canDelete || (currentUserId && att.uploaded_by_user_id === currentUserId);
            return (
              <Box
                key={att.id}
                sx={{
                  p: 1.25,
                  borderRadius: '10px',
                  border: '1px solid',
                  borderColor: 'divider',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 1.5,
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
                  <AttachmentThumbnail attachment={att} />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography
                      sx={{
                        fontSize: 13,
                        fontWeight: 600,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {att.file_name}
                    </Typography>
                    <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>
                      {formatFileSize(att.file_size_bytes)} • {new Date(att.created_at).toLocaleString()}
                    </Typography>
                  </Box>
                </Box>

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
                  {isImage && (
                    <Tooltip title="Preview">
                      <IconButton size="small" onClick={() => handlePreview(att)}>
                        <VisibilityOutlinedIcon sx={{ fontSize: 18 }} />
                      </IconButton>
                    </Tooltip>
                  )}
                  <Tooltip title="Download">
                    <IconButton size="small" onClick={() => handleDownload(att)}>
                      <DownloadOutlinedIcon sx={{ fontSize: 18 }} />
                    </IconButton>
                  </Tooltip>
                  {allowDelete && (
                    <Tooltip title="Delete">
                      <IconButton
                        size="small"
                        color="error"
                        disabled={deleteMutation.isPending}
                        onClick={() => handleDelete(att)}
                      >
                        <DeleteOutlinedIcon sx={{ fontSize: 18 }} />
                      </IconButton>
                    </Tooltip>
                  )}
                </Box>
              </Box>
            );
          })}
        </Box>
      )}

      <Dialog open={Boolean(previewItem)} onClose={closePreview} maxWidth="md" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', py: 1.5 }}>
          <Typography sx={{ fontSize: 15, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {previewItem?.attachment.file_name}
          </Typography>
          <IconButton size="small" onClick={closePreview}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ display: 'flex', justifyContent: 'center', bgcolor: 'action.hover', p: 2 }}>
          {previewItem && (
            <Box
              component="img"
              src={previewItem.url}
              alt={previewItem.attachment.file_name}
              sx={{ maxWidth: '100%', maxHeight: '70vh', objectFit: 'contain', borderRadius: 1 }}
            />
          )}
        </DialogContent>
      </Dialog>
    </Box>
  );
}
