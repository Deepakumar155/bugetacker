import type { Metadata } from 'next';
import Box from '@mui/material/Box';
import LoginShowcase from '@/features/super-admin/auth/components/LoginShowcase';
import LoginForm from '@/features/super-admin/auth/components/LoginForm';

export const metadata: Metadata = {
  title: 'Super Admin Login | INAI Bug Tracer',
};

export default function SuperAdminLoginPage() {
  return (
    <Box sx={{ display: 'flex',minHeight:'100vh', bgcolor: '#F8FAFC' }}>
      <LoginShowcase />
      <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', px: { xs: 2, sm: 4 }, py: 4 }}>
        <LoginForm />
      </Box>
    </Box>
  );
}