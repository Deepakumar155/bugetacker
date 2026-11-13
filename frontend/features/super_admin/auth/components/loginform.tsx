'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Image from 'next/image';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import PasswordInput from '@/components/ui/PasswordInput';
import { loginSchema, type LoginFormValues } from '../schemas/auth.schema';
import { useLogin } from '../hooks/useLogin';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
export default function LoginForm() {
  const { login, isLoading, errorMessage, reset } = useLogin();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  return (
    <Box sx={{ width: '100%', maxWidth: 560, mx: 'auto' }}>
      <Box sx={{ display: 'flex', justifyContent: 'center', mb: { xs: 4, md: 6 } }}>
        <Image src="/images/logo.svg" alt="INAI Sapiens" width={235} height={51} priority />
      </Box>

      <Box
        sx={{
          bgcolor: '#fff',
          borderRadius: '24px',
          border: '1px solid #EEF1F6',
          boxShadow: '0 12px 40px rgba(15, 23, 42, 0.10)',
          px: { xs: 3, sm: 6 },
          pt: { xs: 5, sm: 7 },
          pb: { xs: 4, sm: 6 },
        }}
      >
        <Typography component="h1" sx={{ fontSize: 32, fontWeight: 600, textAlign: 'center', lineHeight: 1.2 }}>
          Super Admin Login
        </Typography>
        <Typography sx={{ textAlign: 'center', color: 'text.secondary', mt: 1, mb: 5, fontSize: 17 }}>
          Platform administration access only
        </Typography>

        <Box component="form" noValidate onSubmit={handleSubmit((values) => login(values))} sx={{ display: 'grid', gap: 3 }}>
          {errorMessage && (
            <Alert severity="error" onClose={reset}>
              {errorMessage}
            </Alert>
          )}

          <Input
  label="Email"
  type="email"
  autoComplete="username"
  placeholder="admin@inaivia.com"
  startIcon={<EmailOutlinedIcon sx={{ fontSize: 20 }} />}
  error={!!errors.email}
  helperText={errors.email?.message}
  {...register('email')}
/>

          <PasswordInput
            label="Password"
            autoComplete="current-password"
            placeholder="Enter your password"
            error={!!errors.password}
            helperText={errors.password?.message}
            {...register('password')}
          />

          <Button type="submit" fullWidth loading={isLoading} sx={{ fontSize: 18 }}>
            Sign In
          </Button>
        </Box>

        <Box sx={{ mt: 4, p: 2, display: 'flex', gap: 1.5, alignItems: 'center', bgcolor: '#F8FAFC', borderRadius: '10px' }}>
          <ShieldOutlinedIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
          <Typography sx={{ fontSize: 14.5, color: 'text.secondary', lineHeight: 1.4 }}>
            This portal is restricted to platform administrators. Unauthorized access attempts are logged.
          </Typography>
        </Box>
      </Box>

      <Typography sx={{ textAlign: 'center', mt: 4, fontSize: 14.5, color: 'text.secondary' }}>
        INAI Sapiens · Platform Administration
      </Typography>
    </Box>
  );
}