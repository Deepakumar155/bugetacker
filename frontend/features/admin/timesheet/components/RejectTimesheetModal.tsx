'use client';

import { useState } from 'react';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import Alert from '@mui/material/Alert';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { useRejectTimesheet } from '../hooks/useTimeLogs';

interface Props {
  open: boolean;
  onClose: () => void;
  timesheetId: string | null;
  onSuccess?: () => void;
}

export default function RejectTimesheetModal({ open, onClose, timesheetId, onSuccess }: Props) {
  const toast = useToast();
  const mutation = useRejectTimesheet();
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const handleClose = () => {
    setReason('');
    setError('');
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!timesheetId) return;
    if (!reason.trim()) {
      setError('Please provide a reason for rejecting this timesheet.');
      return;
    }

    setError('');
    try {
      await mutation.mutateAsync({ id: timesheetId, reason: reason.trim() });
      toast.success('Timesheet rejected with feedback.');
      handleClose();
      onSuccess?.();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Reject Timesheet"
      subtitle="Specify the reason so the submitter can revise their time entries and re-submit."
      width={520}
    >
      <Box component="form" onSubmit={handleSubmit} sx={{ pt: 1 }}>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        <TextField
          label="Rejection Reason"
          multiline
          rows={4}
          fullWidth
          required
          autoFocus
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="E.g., Missing issue logs for Wednesday. Please re-check hours logged on Ticket #204."
          sx={{ mb: 2 }}
        />

        <ModalActions
          onCancel={handleClose}
          submitLabel="Confirm Rejection"
          loading={mutation.isPending}
        />
      </Box>
    </Modal>
  );
}
