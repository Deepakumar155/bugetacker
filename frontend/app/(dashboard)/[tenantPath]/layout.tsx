'use client';

import { ReactNode, useEffect, useMemo, useState } from 'react';
import { useParams, usePathname, useRouter } from 'next/navigation';
import Box from '@mui/material/Box';
import AuthGuard from '@/components/auth/AuthGuard';
import DashboardThemeProvider from '@/providers/DashboardThemeProvider';
import { ToastProvider } from '@/components/feedback/Toast/Toast';
import Sidebar from '@/components/layout/Sidebar/Sidebar';
import Header from '@/components/layout/Header/Header';
import { getAdminNav } from '@/config/navigation';
import { useTenantCurrentUser } from '@/features/admin/auth/hooks/useTenantCurrentUser';
import { useTenantLogout } from '@/features/admin/auth/hooks/useTenantLogout';
import { ROUTES } from '@/lib/constants';
import { slugFromTenantPath, tenantRoute } from '@/lib/tenant-path';
import { getTenantSlug, setTenantSlug } from '@/lib/token-storage';

function AdminShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const router = useRouter();
  const pathname = usePathname();
  const { tenantPath } = useParams<{ tenantPath: string }>();
  const urlSlug = slugFromTenantPath(tenantPath);

  const { data: user, isError, isLoading } = useTenantCurrentUser();
  const logout = useTenantLogout();

  const ownSlug = user?.tenantSlug || getTenantSlug();
  const nav = useMemo(() => (ownSlug ? getAdminNav(ownSlug) : []), [ownSlug]);

  useEffect(() => {
    if (user?.tenantSlug) setTenantSlug(user.tenantSlug);
  }, [user?.tenantSlug]);

  const wrongUrl = !!ownSlug && urlSlug !== ownSlug;
  useEffect(() => {
    if (wrongUrl && ownSlug) router.replace(tenantRoute(ownSlug, 'dashboard'));
  }, [wrongUrl, ownSlug, router]);

  const changePasswordPath = ownSlug ? tenantRoute(ownSlug, 'change-password') : null;
  const mustReset = !!user?.mustResetPassword && pathname !== changePasswordPath;
  useEffect(() => {
    if (mustReset && changePasswordPath) router.replace(changePasswordPath);
  }, [mustReset, changePasswordPath, router]);

  useEffect(() => {
    if (isError && !ownSlug) router.replace(ROUTES.admin.login);
  }, [isError, ownSlug, router]);

  const blocked = isLoading || !ownSlug || wrongUrl || mustReset;

  return (
    <DashboardThemeProvider>
      <ToastProvider>
        <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default', color: 'text.primary' }}>
          <Sidebar
            items={nav}
            badge="TENANT ADMIN"
            collapsed={collapsed}
            onToggleCollapse={() => setCollapsed((c) => !c)}
            mobileOpen={mobileOpen}
            onMobileClose={() => setMobileOpen(false)}
            userName={user?.name ?? user?.email ?? 'Admin'}
            userEmail={user?.email}
            onLogout={() => logout.mutate()}
          />

          <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <Header
              userName={user?.name ?? user?.email ?? 'Admin'}
              userEmail={user?.email}
              userRole="Tenant Admin"
              onMenuClick={() => setMobileOpen(true)}
              onLogout={() => logout.mutate()}
              loggingOut={logout.isPending}
            />
            <Box component="main" sx={{ flex: 1 }}>
              {blocked ? null : children}
            </Box>
          </Box>
        </Box>
      </ToastProvider>
    </DashboardThemeProvider>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGuard portal="tenant" loginPath={ROUTES.admin.login}>
      <AdminShell>{children}</AdminShell>
    </AuthGuard>
  );
}