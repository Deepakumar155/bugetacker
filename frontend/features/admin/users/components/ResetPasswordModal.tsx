'use client';

import { useState } from 'react';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import Alert from '@mui/material/Alert';
import Typography from '@mui/material/Typography';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { useMutation } from '@tanstack/react-query';
import { resetUserPassword } from '@/api/users.api';
import type { TenantUser } from '../types/users.types';

interface Props {
  user: TenantUser | null;
  open: boolean;
  onClose: () => void;
}

export default function ResetPasswordModal({ user, open, onClose }: Props) {
  const toast = useToast();
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: () => resetUserPassword(user!.id, newPassword),
    onSuccess: () => {
      toast.success(`Password reset for ${user?.name}. They must change it on next login.`);
      handleClose();
    },
    onError: (err) => setError(getErrorMessage(err)),
  });

  const handleClose = () => {
    setNewPassword(''); setConfirm(''); setError(''); mutation.reset(); onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) { setError('Password must be at least 6 characters'); return; }
    if (newPassword !== confirm) { setError('Passwords do not match'); return; }
    setError('');
    mutation.mutate();
  };

  return (
    <Modal open={open} onClose={handleClose} title="Reset User Password" width={440}>
      <Box component="form" noValidate onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2.5, pt: 1 }}>
        {(error || mutation.isError) && <Alert severity="error">{error || getErrorMessage(mutation.error)}</Alert>}

        <Typography sx={{ fontSize: 13.5, color: "text.secondary" }}>
          Resetting the password for <strong>{user?.name}</strong>. The user will be required to change it on next login.
        </Typography>

        <TextField
          label="New Password *"
          size="small" fullWidth type="password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          slotProps={{ htmlInput: { minLength: 6 } }}
        />
        <TextField
          label="Confirm Password *"
          size="small" fullWidth type="password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />

        <ModalActions onCancel={handleClose} submitLabel="Reset Password" loading={mutation.isPending} />
      </Box>
    </Modal>
  );
}
