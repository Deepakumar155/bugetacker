'use client';

import { ReactNode, useState } from 'react';
import Box from '@mui/material/Box';
import DashboardThemeProvider from '@/providers/DashboardThemeProvider';
import { ToastProvider } from '@/components/feedback/Toast/Toast';
import Sidebar from '@/components/layout/Sidebar/Sidebar';
import Header from '@/components/layout/Header/Header';
import { ADMIN_NAV } from '@/config/navigation';
import { useTenantCurrentUser } from '@/features/admin/auth/hooks/useTenantCurrentUser';
import { useTenantLogout } from '@/features/admin/auth/hooks/useTenantLogout';

export default function AdminLayout({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const { data: user } = useTenantCurrentUser();
  const logout = useTenantLogout();

  return (
    <DashboardThemeProvider>
      <ToastProvider>
        <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default', color: 'text.primary' }}>
          <Sidebar
            items={ADMIN_NAV}
            badge="TENANT ADMIN"
            collapsed={collapsed}
            onToggleCollapse={() => setCollapsed((c) => !c)}
            mobileOpen={mobileOpen}
            onMobileClose={() => setMobileOpen(false)}
          />

          <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <Header
              userName={user?.name ?? user?.email ?? 'Admin'}
              userRole="Tenant Admin"
              onMenuClick={() => setMobileOpen(true)}
              onLogout={() => logout.mutate()}
              loggingOut={logout.isPending}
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