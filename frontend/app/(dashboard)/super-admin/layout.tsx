
'use client';

import { ReactNode, useState } from 'react';
import Box from '@mui/material/Box';

import AuthGuard from '@/components/auth/AuthGuard';
import DashboardThemeProvider from '@/providers/DashboardThemeProvider';
import { ToastProvider } from '@/components/feedback/Toast/Toast';
import Sidebar from '@/components/layout/Sidebar/Sidebar';
import Header from '@/components/layout/Header/Header';

import { SUPER_ADMIN_NAV } from '@/config/navigation';
import { useCurrentUser } from '@/features/super-admin/auth/hooks/useCurrentUser';
import { useLogout } from '@/features/super-admin/auth/hooks/useLogout';

import { ROUTES } from '@/lib/constants';
import { formatRole } from '@/lib/utils';

function SuperAdminShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const { data: user } = useCurrentUser();
  const logout = useLogout();
  const favoritesKey = user?.email
    ? `super-admin:${user.email.toLowerCase()}`
    : undefined;

  const adminUrl = process.env.NEXT_PUBLIC_ADMIN_URL;

  const handleToggleCollapse = () => {
    setCollapsed((prev) => !prev);
  };

  const handleMobileClose = () => {
    setMobileOpen(false);
  };

  const handleMenuClick = () => {
    setMobileOpen(true);
  };

  const handleLogout = () => {
    if (!logout.isPending) {
      logout.mutate();
    }
  };

  return (
    <DashboardThemeProvider>
      <ToastProvider>
        <Box
          sx={{
            display: 'flex',
            minHeight: '100vh',
            bgcolor: 'background.default',
            color: 'text.primary',
          }}
        >
          <Sidebar
            items={SUPER_ADMIN_NAV}
            badge="PLATFORM ADMIN"
            collapsed={collapsed}
            onToggleCollapse={handleToggleCollapse}
            mobileOpen={mobileOpen}
            onMobileClose={handleMobileClose}
            userName={user?.name ?? user?.email ?? 'Super Admin'}
            userEmail={user?.email}
            favoritesKey={favoritesKey}
            onLogout={handleLogout}
          />

          <Box
            sx={{
              flex: 1,
              minWidth: 0,
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <Header
              userName={user?.name ?? user?.email ?? 'Super Admin'}
               userEmail={user?.email}     
              userRole={formatRole(user?.role)}
              onMenuClick={handleMenuClick}
              onLogout={handleLogout}
              loggingOut={logout.isPending}
              externalLink={
                adminUrl
                  ? {
                      label: 'Go to Admin Login',
                      href: adminUrl,
                    }
                  : undefined
              }
            />

            <Box
              component="main"
              sx={{
                flex: 1,
                minWidth: 0,
                width: '100%',
              }}
            >
              {children}
            </Box>
          </Box>
        </Box>
      </ToastProvider>
    </DashboardThemeProvider>
  );
}

export default function SuperAdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <AuthGuard
      portal="superAdmin"
      loginPath={ROUTES.superAdmin.login}
    >
      <SuperAdminShell>
        {children}
      </SuperAdminShell>
    </AuthGuard>
  );
}
