'use client';

import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import Button from '@/components/ui/Button/Button';
import CheckboxCard from '@/components/ui/Checkbox/Checkbox';
import GeneratedPasswordField from '@/components/ui/GeneratedPasswordField/GeneratedPasswordField';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { overlay } from '@/lib/ui-colors';
import { resetDemoPasswordSchema, type ResetDemoPasswordValues } from '../schemas/demo-user.schema';
import { useResetDemoUserPassword } from '../hooks/useDemoUsers';
import type { DemoUser } from '../types/demo-users.types';

const DEFAULTS: ResetDemoPasswordValues = {
  password: '',
  requirePasswordReset: false,
};

interface ResetDemoPasswordModalProps {
  open: boolean;
  demoUser: DemoUser | null;
  onClose: () => void;
}

export default function ResetDemoPasswordModal({ open, demoUser, onClose }: ResetDemoPasswordModalProps) {
  const toast = useToast();
  const mutation = useResetDemoUserPassword();
  const [updatedPassword, setUpdatedPassword] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    reset,
    formState: { errors },
  } = useForm<ResetDemoPasswordValues>({
    resolver: zodResolver(resetDemoPasswordSchema),
    defaultValues: DEFAULTS,
  });

  const handleClose = () => {
    reset(DEFAULTS);
    setUpdatedPassword(null);
    mutation.reset();
    onClose();
  };

  const onSubmit = (values: ResetDemoPasswordValues) => {
    if (!demoUser) return;
    mutation.mutate(
      { id: demoUser.id, values },
      {
        onSuccess: () => {
          toast.success(`Password updated for ${demoUser.email}`);
          setUpdatedPassword(values.password);
        },
      },
    );
  };

  const handleCopy = async () => {
    if (!demoUser || !updatedPassword) return;
    const loginUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : '/login';
    try {
      await navigator.clipboard.writeText(`Login URL: ${loginUrl}\nEmail: ${demoUser.email}\nPassword: ${updatedPassword}`);
      toast.success('Credentials copied');
    } catch {
      toast.error('Could not copy to clipboard');
    }
  };

  return (
    <Modal
      open={open && !!demoUser}
      onClose={handleClose}
      title="Reset Demo Password"
      subtitle={demoUser ? `Target user: ${demoUser.email}` : undefined}
      width={520}
    >
      {updatedPassword ? (
        <Box sx={{ display: 'grid', gap: 2.25 }}>
          <Alert severity="success">
            Password updated and existing sessions have been invalidated.
          </Alert>
          <Box sx={{ p: 2, borderRadius: '10px', border: '1px solid', borderColor: 'divider', bgcolor: (t) => overlay(t, 0.03), display: 'grid', gap: 1 }}>
            <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
              Email: <Box component="span" sx={{ fontFamily: 'monospace', fontWeight: 600, color: 'text.primary' }}>{demoUser?.email}</Box>
            </Typography>
            <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
              New Password: <Box component="span" sx={{ fontFamily: 'monospace', fontWeight: 600, color: 'text.primary' }}>{updatedPassword}</Box>
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1.5 }}>
            <Button variant="outlined" startIcon={<ContentCopyOutlinedIcon />} onClick={handleCopy}>
              Copy Credentials
            </Button>
            <Button onClick={handleClose}>Done</Button>
          </Box>
        </Box>
      ) : (
        <Box component="form" noValidate onSubmit={handleSubmit(onSubmit)} sx={{ display: 'grid', gap: 2.25 }}>
          {mutation.isError && <Alert severity="error">{getErrorMessage(mutation.error)}</Alert>}

          <GeneratedPasswordField
            label="New Password *"
            placeholder="Enter or generate password"
            onGenerate={(pwd) => setValue('password', pwd, { shouldValidate: true })}
            error={!!errors.password}
            helperText={
              errors.password?.message ??
              'Min 8 chars with uppercase, lowercase, number and special character.'
            }
            {...register('password')}
          />

          <Controller
            name="requirePasswordReset"
            control={control}
            render={({ field }) => (
              <CheckboxCard
                checked={field.value}
                onChange={field.onChange}
                title="Require password change on next login"
                description="Leave unchecked if the demo user should enter the workspace directly."
              />
            )}
          />

          <ModalActions onCancel={handleClose} submitLabel="Set Password" loading={mutation.isPending} />
        </Box>
      )}
    </Modal>
  );
}
