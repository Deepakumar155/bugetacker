'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import PageHeader from '@/components/layout/PageHeader/PageHeader';
import Button from '@/components/ui/Button/Button';
import PasswordInput from '@/components/ui/Input/PasswordInput';
import { changePasswordSchema, type ChangePasswordValues } from '../schemas/change-password.schema';
import { useChangeTenantPassword } from '../hooks/useChangeTenantPassword';
import { useTenantCurrentUser } from '../hooks/useTenantCurrentUser';

export default function ChangePasswordForm() {
  const { data: user } = useTenantCurrentUser();
  const { changePassword, isLoading, errorMessage, reset } = useChangeTenantPassword();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const onSubmit = (v: ChangePasswordValues) =>
    changePassword({ currentPassword: v.currentPassword, newPassword: v.newPassword });

  return (
    <PageContainer>
      <PageHeader
        title="Change Password"
        subtitle={
          user?.mustResetPassword
            ? 'Set a new password to continue'
            : 'Update the password you use to sign in'
        }
      />

      <Box
        component="form"
        noValidate
        onSubmit={handleSubmit(onSubmit)}
        sx={{
          display: 'grid',
          gap: 2,
          maxWidth: 520,
          p: { xs: 3, sm: 4 },
          borderRadius: '16px',
          border: '1px solid',
          borderColor: 'divider',
          bgcolor: 'background.paper',
        }}
      >
        {user?.mustResetPassword && (
          <Alert severity="info">
            Your administrator asked you to set a new password before using the workspace.
          </Alert>
        )}
        {errorMessage && (
          <Alert severity="error" onClose={reset}>
            {errorMessage}
          </Alert>
        )}

        <PasswordInput
          label="Current password"
          autoComplete="current-password"
          placeholder="Enter your current password"
          error={!!errors.currentPassword}
          helperText={errors.currentPassword?.message}
          {...register('currentPassword')}
        />
        <PasswordInput
          label="New password"
          autoComplete="new-password"
          placeholder="Enter a new password"
          error={!!errors.newPassword}
          helperText={errors.newPassword?.message}
          {...register('newPassword')}
        />
        <PasswordInput
          label="Confirm new password"
          autoComplete="new-password"
          placeholder="Re-enter the new password"
          error={!!errors.confirmPassword}
          helperText={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />

        <Button type="submit" fullWidth loading={isLoading} sx={{ fontSize: 15 }}>
          Update Password
        </Button>
      </Box>
    </PageContainer>
  );
}