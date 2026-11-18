import type { Metadata } from 'next';
import Box from '@mui/material/Box';
import TenantLoginShowcase from '@/features/admin/auth/components/TenantLoginShowcase';
import TenantLoginForm from '@/features/admin/auth/components/TenantLoginForm';

export const metadata: Metadata = {
  title: 'Admin Login | INAI Bug Tracer',
};

export default function AdminLoginPage() {
  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: '#F8FAFC' }}>
      <TenantLoginShowcase />
      <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', px: { xs: 2, sm: 4 }, py: 4 }}>
        <TenantLoginForm />
      </Box>
    </Box>
  );
}