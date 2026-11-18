'use client';

import { ReactNode, useState } from 'react';
import Box from '@mui/material/Box';
import DashboardThemeProvider from '@/providers/DashboardThemeProvider';
import { ToastProvider } from '@/components/feedback/Toast/Toast';
import Sidebar from '@/components/layout/Sidebar/Sidebar';
import Header from '@/components/layout/Header/Header';
import { SUPER_ADMIN_NAV } from '@/config/navigation';
import { useCurrentUser } from '@/features/super-admin/auth/hooks/useCurrentUser';
import { useLogout } from '@/features/super-admin/auth/hooks/useLogout';
import { ROUTES } from '@/lib/constants';
import { formatRole } from '@/lib/utils';

export default function SuperAdminLayout({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const { data: user } = useCurrentUser();
  const logout = useLogout();

  return (
    <DashboardThemeProvider>
      <ToastProvider>
        <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default', color: 'text.primary' }}>
          <Sidebar
            items={SUPER_ADMIN_NAV}
            badge="PLATFORM ADMIN"
            collapsed={collapsed}
            onToggleCollapse={() => setCollapsed((c) => !c)}
            mobileOpen={mobileOpen}
            onMobileClose={() => setMobileOpen(false)}
          />

          <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <Header
              userName={user?.name ?? user?.email ?? 'Super Admin'}
              userRole={formatRole(user?.role)}
              onMenuClick={() => setMobileOpen(true)}
              onLogout={() => logout.mutate()}
              loggingOut={logout.isPending}
              externalLink={{ label: 'Go to Admin Login', href: ROUTES.admin.login }}
            />
            <Box component="main" sx={{ flex: 1 }}>
              {children}
            </Box>
          </Box>
        </Box>
      </ToastProvider>
    </DashboardThemeProvider>
  );
}