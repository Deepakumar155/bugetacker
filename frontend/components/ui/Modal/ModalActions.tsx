'use client';

import Box from '@mui/material/Box';
import Button from '@/components/ui/Button/Button';

interface ModalActionsProps {
  onCancel: () => void;
  submitLabel: string;
  loading?: boolean;
  disabled?: boolean;
  cancelLabel?: string;
}

export default function ModalActions({ onCancel, submitLabel, loading = false, disabled = false, cancelLabel = 'Cancel' }: ModalActionsProps) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5, pt: 1 }}>
      <Button variant="outlined" color="inherit" onClick={onCancel} sx={{ py: 0.9, px: 3, fontSize: 14 }}>
        {cancelLabel}
      </Button>
      <Button type="submit" loading={loading} disabled={disabled} sx={{ py: 0.9, px: 3, fontSize: 14 }}>
        {submitLabel}
      </Button>
    </Box>
  );
}