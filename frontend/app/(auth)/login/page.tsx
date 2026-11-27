import type { Metadata } from 'next';
import Box from '@mui/material/Box';
import TenantLoginShowcase from '@/features/admin/auth/components/TenantLoginShowcase';
import UnifiedLoginForm from '@/features/auth/components/UnifiedLoginForm';

export const metadata: Metadata = {
  title: 'Sign In | INAI Bug Tracker',
};

export default function LoginPage() {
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
        <UnifiedLoginForm />
      </Box>
    </Box>
  );
}
