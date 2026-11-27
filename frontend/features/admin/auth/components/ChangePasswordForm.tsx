'use client';

import Image from 'next/image';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import MuiButton from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { keyframes } from '@mui/material/styles';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import PageHeader from '@/components/layout/PageHeader/PageHeader';
import Button from '@/components/ui/Button/Button';
import PasswordInput from '@/components/ui/Input/PasswordInput';
import TenantLoginShowcase from './TenantLoginShowcase';
import { changePasswordSchema, type ChangePasswordValues } from '../schemas/change-password.schema';
import { useChangeTenantPassword } from '../hooks/useChangeTenantPassword';
import { useTenantCurrentUser } from '../hooks/useTenantCurrentUser';
import { useTenantLogout } from '../hooks/useTenantLogout';

const fadeUp = keyframes`
  from { opacity: 0; transform: translateY(18px); }
  to   { opacity: 1; transform: translateY(0); }
`;

const STEP = 0.1;
const reveal = (index: number) => ({
  opacity: 0,
  animation: `${fadeUp} 0.55s ease-out ${(index * STEP).toFixed(2)}s forwards`,
  '@media (prefers-reduced-motion: reduce)': {
    opacity: 1,
    animation: 'none',
  },
});

export default function ChangePasswordForm() {
  const { data: user } = useTenantCurrentUser();
  const { changePassword, isLoading, errorMessage, reset } = useChangeTenantPassword();
  const logout = useTenantLogout();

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

  if (user?.mustResetPassword) {
    return (
      <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: '#F8FAFC' }}>
        <TenantLoginShowcase />
        <Box
          sx={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            px: { xs: 2, sm: 4 },
            py: 4,
          }}
        >
          <Box sx={{ width: '100%', maxWidth: 530, mx: 'auto' }}>
            <Box sx={{ display: 'flex', justifyContent: 'center', mb: 4, ...reveal(0) }}>
              <Image src="/images/logo.svg" alt="INAI Bug Tracker" width={300} height={51} priority />
            </Box>

            <Box
              sx={{
                bgcolor: '#fff',
                borderRadius: '24px',
                border: '1px solid #EEF1F6',
                boxShadow: '0 12px 40px rgba(15, 23, 42, 0.10)',
                px: { xs: 3, sm: 4 },
                pt: { xs: 4, sm: 5 },
                pb: { xs: 3.5, sm: 4 },
                ...reveal(1),
              }}
            >
              <Typography
                component="h1"
                sx={{ fontSize: 28, fontWeight: 500, textAlign: 'center', lineHeight: 1.2, ...reveal(2) }}
              >
                Set New Password
              </Typography>
              <Typography
                sx={{ textAlign: 'center', color: 'text.secondary', mt: 0.75, mb: 4, fontSize: 13, ...reveal(3) }}
              >
                Welcome, {user.name || user.email}. Replace your temporary password to continue.
              </Typography>

              <Box component="form" noValidate onSubmit={handleSubmit(onSubmit)} sx={{ display: 'grid', gap: 2 }}>
                {errorMessage && (
                  <Alert severity="error" onClose={reset}>
                    {errorMessage}
                  </Alert>
                )}

                <Box sx={{ ...reveal(4) }}>
                  <PasswordInput
                    label="Temporary password"
                    autoComplete="current-password"
                    placeholder="Enter your temporary password"
                    error={!!errors.currentPassword}
                    helperText={errors.currentPassword?.message}
                    {...register('currentPassword')}
                  />
                </Box>

                <Box sx={{ ...reveal(5) }}>
                  <PasswordInput
                    label="New password"
                    autoComplete="new-password"
                    placeholder="Min 8 chars, upper, lower, number & symbol"
                    error={!!errors.newPassword}
                    helperText={errors.newPassword?.message}
                    {...register('newPassword')}
                  />
                </Box>

                <Box sx={{ ...reveal(6) }}>
                  <PasswordInput
                    label="Confirm new password"
                    autoComplete="new-password"
                    placeholder="Re-enter your new password"
                    error={!!errors.confirmPassword}
                    helperText={errors.confirmPassword?.message}
                    {...register('confirmPassword')}
                  />
                </Box>

                <Box sx={{ mt: 0.5, ...reveal(7) }}>
                  <Button type="submit" fullWidth loading={isLoading} sx={{ fontSize: 15 }}>
                    Update Password &amp; Continue
                  </Button>
                </Box>
              </Box>

              <Box
                sx={{
                  mt: 2.5,
                  p: 1.5,
                  display: 'flex',
                  gap: 1.5,
                  alignItems: 'center',
                  bgcolor: '#F8FAFC',
                  borderRadius: '10px',
                  ...reveal(8),
                }}
              >
                <ShieldOutlinedIcon sx={{ fontSize: 18, color: 'text.secondary', flexShrink: 0 }} />
                <Typography sx={{ fontSize: 12, color: 'text.secondary', lineHeight: 1.4 }}>
                  For your security, your temporary password must be changed before accessing your workspace.
                </Typography>
              </Box>

              <Box sx={{ mt: 2, display: 'flex', justifyContent: 'center', ...reveal(9) }}>
                <MuiButton
                  size="small"
                  color="inherit"
                  startIcon={<LogoutOutlinedIcon sx={{ fontSize: 16 }} />}
                  disabled={logout.isPending}
                  onClick={() => logout.mutate()}
                  sx={{ fontSize: 12.5, color: 'text.secondary', textTransform: 'none' }}
                >
                  Sign in with a different account
                </MuiButton>
              </Box>
            </Box>

            <Typography sx={{ textAlign: 'center', mt: 2, fontSize: 12, color: 'text.secondary', ...reveal(10) }}>
              INAI Bug Tracker
            </Typography>
          </Box>
        </Box>
      </Box>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title="Change Password"
        subtitle="Update the password you use to sign in"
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
