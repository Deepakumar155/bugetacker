'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Image from 'next/image';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import { keyframes } from '@mui/material/styles';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import Button from '@/components/ui/Button/Button';
import Input from '@/components/ui/Input/Input';
import PasswordInput from '@/components/ui/Input/PasswordInput';
import { loginSchema, type LoginFormValues } from './login.schema';

// ---------- Animation ----------
const fadeUp = keyframes`
  from { opacity: 0; transform: translateY(18px); }
  to   { opacity: 1; transform: translateY(0); }
`;

const STEP = 0.12; // seconds
const reveal = (index: number) => ({
  opacity: 0,
  animation: `${fadeUp} 0.6s ease-out ${(index * STEP).toFixed(2)}s forwards`,
  '@media (prefers-reduced-motion: reduce)': {
    opacity: 1,
    animation: 'none',
  },
});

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
    <Box sx={{ width: '100%', maxWidth: 530,mx:'auto' }}>
      {/* 0: logo */}
      <Box sx={{ display: 'flex', justifyContent: 'center', mb: { xs: 4, md: 4 }, ...reveal(0) }}>
        <Image src="/images/logo.svg" alt="INAI Bug Tracker" width={300} height={51} priority />
      </Box>

      {/* 1: card */}
      <Box
        sx={{
          bgcolor: '#fff',
          borderRadius: '24px',
          border: '1px solid #EEF1F6',
          boxShadow: '0 12px 40px rgba(15, 23, 42, 0.10)',
          px: { xs: 3, sm: 4 },
          pt: { xs: 5, sm: 5 },
          pb: { xs: 4, sm: 4 },
          ...reveal(1),
        }}
      >
        {/* 2: title */}
        <Typography component="h1" sx={{ fontSize: 28, fontWeight: 500, textAlign: 'center', lineHeight: 1.2, ...reveal(2) }}>
          {title}
        </Typography>
        {/* 3: subtitle */}
        <Typography sx={{ textAlign: 'center', color: 'text.secondary', mb: 5, fontSize: 13, ...reveal(3) }}>
          {subtitle}
        </Typography>

        <Box component="form" noValidate onSubmit={handleSubmit(onSubmit)} sx={{ display: 'grid', gap: 2 }}>
          {errorMessage && (
            <Alert severity="error" onClose={onDismissError}>
              {errorMessage}
            </Alert>
          )}

          {/* 4: email */}
          <Box sx={{ ...reveal(4) }}>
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
          </Box>

          {/* 5: password */}
          <Box sx={{ ...reveal(5) }}>
            <PasswordInput
              label="Password"
              autoComplete="current-password"
              placeholder="Enter your password"
              error={!!errors.password}
              helperText={errors.password?.message}
              {...register('password')}
            />
          </Box>

          {/* 6: button */}
          <Box sx={{ ...reveal(6) }}>
            <Button type="submit" fullWidth loading={isLoading} sx={{ fontSize: 15 }}>
              Sign In
            </Button>
          </Box>
        </Box>

        {/* 7: notice */}
        <Box sx={{ mt: 2, display: 'flex', gap: 1.5, alignItems: 'center', bgcolor: '#F8FAFC', borderRadius: '10px', ...reveal(7) }}>
          <ShieldOutlinedIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
          <Typography sx={{ fontSize: 12, color: 'text.secondary', lineHeight: 1.4 }}>{notice}</Typography>
        </Box>
      </Box>

      {/* 8: footer */}
      <Typography sx={{ textAlign: 'center', mt: 2, fontSize: 12, color: 'text.secondary', ...reveal(8) }}>{footer}</Typography>
    </Box>
  );
}