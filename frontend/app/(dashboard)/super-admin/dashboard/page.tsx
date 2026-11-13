'use client';

import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@/components/ui/Button';
import { useCurrentUser } from '@/features/super_admin/auth/hooks/useCurrentUser';
import { useLogout } from '@/features/super_admin/auth/hooks/useLogout';

export default function SuperAdminDashboardPage() {
  const { data: user, isLoading } = useCurrentUser();
  const logout = useLogout();

  return (
    <Box sx={{ p: 4, display: 'grid', gap: 2, maxWidth: 480 }}>
      
      <Typography color="text.secondary">
        {isLoading ? 'Loading...' : `Welcome, ${user?.name ?? user?.email ?? 'Admin'}`}
      </Typography>
      <Button loading={logout.isPending} onClick={() => logout.mutate()}>
        Logout
      </Button>
    </Box>
  );
}