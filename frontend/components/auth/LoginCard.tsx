'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Image from 'next/image';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import Button from '@/components/ui/Button/Button';
import Input from '@/components/ui/Input/Input';
import PasswordInput from '@/components/ui/Input/PasswordInput';
import { loginSchema, type LoginFormValues } from './login.schema';

interface LoginCardProps {
  title: string;
  subtitle: string;
  notice: string;
  footer: string;
  emailPlaceholder?: string;
  isLoading: boolean;
  errorMessage: string | null;
  onSubmit: (values: LoginFormValues) => void;
  onDismissError: () => void;
}

export default function LoginCard({
  title,
  subtitle,
  notice,
  footer,
  emailPlaceholder = 'name@company.com',
  isLoading,
  errorMessage,
  onSubmit,
  onDismissError,
}: LoginCardProps) {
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
          {title}
        </Typography>
        <Typography sx={{ textAlign: 'center', color: 'text.secondary', mt: 1, mb: 5, fontSize: 17 }}>
          {subtitle}
        </Typography>

        <Box component="form" noValidate onSubmit={handleSubmit(onSubmit)} sx={{ display: 'grid', gap: 3 }}>
          {errorMessage && (
            <Alert severity="error" onClose={onDismissError}>
              {errorMessage}
            </Alert>
          )}

          <Input
            label="Email"
            type="email"
            autoComplete="username"
            placeholder={emailPlaceholder}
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
          <Typography sx={{ fontSize: 14.5, color: 'text.secondary', lineHeight: 1.4 }}>{notice}</Typography>
        </Box>
      </Box>

      <Typography sx={{ textAlign: 'center', mt: 4, fontSize: 14.5, color: 'text.secondary' }}>{footer}</Typography>
    </Box>
  );
}