'use client';

import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import MuiButton from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import Button from '@/components/ui/Button/Button';
import Input from '@/components/ui/Input/Input';
import Modal from '@/components/ui/Modal/Modal';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { generatePassword } from '@/lib/utils';
import { overlay } from '@/lib/ui-colors';
import { resetPasswordSchema, type ResetPasswordValues } from '../schemas/reset-password.schema';
import { useResetTenantAdminPassword } from '../hooks/useResetTenantAdminPassword';
import type { Tenant } from '../types/tenants.types';

const DEFAULTS: ResetPasswordValues = { temporaryPassword: '', requirePasswordReset: true };

interface ResetAdminPasswordModalProps {
  open: boolean;
  tenant: Tenant | null;
  onClose: () => void;
}

export default function ResetAdminPasswordModal({ open, tenant, onClose }: ResetAdminPasswordModalProps) {
  const toast = useToast();
  const mutation = useResetTenantAdminPassword();
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    reset,
    formState: { errors },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: DEFAULTS,
  });

  const handleClose = () => {
    reset(DEFAULTS);
    setShowPassword(false);
    mutation.reset();
    onClose();
  };

  const handleGenerate = () => {
    setValue('temporaryPassword', generatePassword(), { shouldValidate: true });
    setShowPassword(true);
  };

  const onSubmit = (values: ResetPasswordValues) => {
    if (!tenant) return;
    mutation.mutate(
      { id: tenant.id, values },
      {
        onSuccess: () => {
          toast.success(`Password reset for ${tenant.adminEmail}`);
          handleClose();
        },
      },
    );
  };

  return (
    <Modal
      open={open && !!tenant}
      onClose={handleClose}
      width={560}
      title={`Reset Admin Password — ${tenant?.name ?? ''}`}
      subtitle={tenant ? `Manage administrator credentials for ${tenant.adminEmail}` : undefined}
    >
      <Box component="form" noValidate onSubmit={handleSubmit(onSubmit)} sx={{ display: 'grid', gap: 2.5 }}>
        {mutation.isError && <Alert severity="error">{getErrorMessage(mutation.error)}</Alert>}

        <Box sx={{ px: 2, py: 1.5, borderRadius: '10px', border: '1px solid', borderColor: 'divider', bgcolor: (t) => overlay(t, 0.04) }}>
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
            Target Administrator:{' '}
            <Box component="span" sx={{ fontFamily: 'monospace', fontWeight: 600, color: 'text.primary' }}>
              {tenant?.adminEmail}
            </Box>
          </Typography>
        </Box>

        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography component="label" htmlFor="reset-temp-password" sx={{ fontSize: 13, fontWeight: 600 }}>
              Temporary Password *
            </Typography>
            <MuiButton
              size="small"
              variant="text"
              onClick={handleGenerate}
              startIcon={<AutoAwesomeOutlinedIcon sx={{ fontSize: 16 }} />}
              sx={{ fontSize: 13 }}
            >
              Generate
            </MuiButton>
          </Box>
          <Input
            id="reset-temp-password"
            type={showPassword ? 'text' : 'password'}
            placeholder="Enter or generate temporary password"
            autoComplete="new-password"
            error={!!errors.temporaryPassword}
            helperText={
              errors.temporaryPassword?.message ??
              'Min 8 chars with uppercase, lowercase, number and special character.'
            }
            endAdornment={
              <IconButton
                edge="end"
                size="small"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
                onMouseDown={(e) => e.preventDefault()}
              >
                {showPassword ? <VisibilityOffOutlinedIcon sx={{ fontSize: 18 }} /> : <VisibilityOutlinedIcon sx={{ fontSize: 18 }} />}
              </IconButton>
            }
            {...register('temporaryPassword')}
          />
        </Box>

        <Controller
          name="requirePasswordReset"
          control={control}
          render={({ field }) => (
            <Box sx={{ p: 1.5, borderRadius: '10px', border: '1px solid', borderColor: 'divider', bgcolor: (t) => overlay(t, 0.03) }}>
              <FormControlLabel
                sx={{ alignItems: 'flex-start', m: 0 }}
                control={
                  <Checkbox size="small" checked={field.value} onChange={(e) => field.onChange(e.target.checked)} sx={{ p: 0.5, mr: 1 }} />
                }
                label={
                  <Box>
                    <Typography sx={{ fontSize: 13, fontWeight: 600 }}>Require password reset on first login</Typography>
                    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                      Prompts the admin to choose a permanent password immediately upon logging in with this temporary password.
                    </Typography>
                  </Box>
                }
              />
            </Box>
          )}
        />

        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5, pt: 1 }}>
          <Button variant="outlined" color="inherit" onClick={handleClose} sx={{ py: 0.9, px: 3, fontSize: 14 }}>
            Cancel
          </Button>
          <Button type="submit" loading={mutation.isPending} sx={{ py: 0.9, px: 3, fontSize: 14 }}>
            Set Password
          </Button>
        </Box>
      </Box>
    </Modal>
  );
}