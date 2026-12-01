'use client';

import { ReactNode, useEffect, useMemo, useState } from 'react';
import { useParams, usePathname, useRouter } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import TimerOutlinedIcon from '@mui/icons-material/TimerOutlined';
import { formatExpiryDateTime, formatRemainingDuration } from '@/lib/utils';
import AuthGuard from '@/components/auth/AuthGuard';
import DashboardThemeProvider from '@/providers/DashboardThemeProvider';
import { ToastProvider } from '@/components/feedback/Toast/Toast';
import Sidebar from '@/components/layout/Sidebar/Sidebar';
import Header from '@/components/layout/Header/Header';
import { getAdminNav } from '@/config/navigation';
import { useTenantCurrentUser } from '@/features/admin/auth/hooks/useTenantCurrentUser';
import { useTenantLogout } from '@/features/admin/auth/hooks/useTenantLogout';
import { ROUTES } from '@/lib/constants';
import { hasAnyPermission, isAdminUser, PERMISSIONS } from '@/lib/permissions';
import { slugFromTenantPath, tenantRoute } from '@/lib/tenant-path';
import { getTenantSlug, setTenantSlug } from '@/lib/token-storage';
import { formatRole } from '@/lib/utils';

function AdminShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const router = useRouter();
  const pathname = usePathname();
  const { tenantPath } = useParams<{ tenantPath: string }>();
  const urlSlug = slugFromTenantPath(tenantPath);

  const { data: user, isError, isLoading } = useTenantCurrentUser();
  const logout = useTenantLogout();

  const ownSlug = user?.tenantSlug || getTenantSlug();
  const allNav = useMemo(() => (ownSlug ? getAdminNav(ownSlug) : []), [ownSlug]);
  const visibleNav = useMemo(() => {
    if (!user) return [];
    return allNav.filter((item) => hasAnyPermission(user, item.requiredPermissions));
  }, [allNav, user]);
  const favoritesKey =
    ownSlug && user?.email
      ? `tenant:${ownSlug}:${user.email.toLowerCase()}`
      : undefined;
  const isAdmin = isAdminUser(user);
  const showAdminHub =
    isAdmin ||
    visibleNav.some((i) => ['users', 'roles', 'approvals', 'settings', 'audit-logs'].includes(i.id));
  const displayRole = user?.role ? formatRole(user.role) : 'Member';

  const quickCreateAccess = useMemo(
    () => ({
      issue: hasAnyPermission(user, PERMISSIONS.issuesCreate),
      project: hasAnyPermission(user, PERMISSIONS.projectsCreate),
      team: hasAnyPermission(user, PERMISSIONS.teamsCreate),
      time: hasAnyPermission(user, PERMISSIONS.timesheetsWrite),
    }),
    [user],
  );

  const matchedNavItem = useMemo(() => {
    if (!pathname) return null;
    return (
      allNav.find(
        (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
      ) ?? null
    );
  }, [allNav, pathname]);

  useEffect(() => {
    if (user?.tenantSlug) setTenantSlug(user.tenantSlug);
  }, [user?.tenantSlug]);

  const wrongUrl = !!ownSlug && urlSlug !== ownSlug;
  useEffect(() => {
    if (wrongUrl && ownSlug) router.replace(tenantRoute(ownSlug, 'dashboard'));
  }, [wrongUrl, ownSlug, router]);

  const changePasswordPath = ownSlug ? tenantRoute(ownSlug, 'change-password') : null;
  const isChangePasswordRoute = Boolean(
    (changePasswordPath && pathname === changePasswordPath) ||
      pathname?.endsWith('/change-password'),
  );
  const mustReset = !!user?.mustResetPassword && pathname !== changePasswordPath;
  const isForcedResetScreen = !!user?.mustResetPassword && isChangePasswordRoute;

  useEffect(() => {
    if (mustReset && changePasswordPath) router.replace(changePasswordPath);
  }, [mustReset, changePasswordPath, router]);

  useEffect(() => {
    if (isError && !ownSlug) router.replace(ROUTES.admin.login);
  }, [isError, ownSlug, router]);

  useEffect(() => {
    if (!user?.isDemo || !user?.demoExpiresAt) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [user?.isDemo, user?.demoExpiresAt]);

  const demoRemainingSeconds =
    user?.isDemo && user?.demoExpiresAt
      ? Math.max(0, Math.floor((new Date(user.demoExpiresAt).getTime() - nowMs) / 1000))
      : null;

  if (mustReset || (isLoading && isChangePasswordRoute)) {
    return <Box sx={{ minHeight: '100vh', bgcolor: '#F8FAFC' }} />;
  }

  if (isForcedResetScreen) {
    return <ToastProvider>{children}</ToastProvider>;
  }

  const blocked = isLoading || !ownSlug || wrongUrl;
  const routeDenied =
    !blocked &&
    Boolean(user) &&
    pathname !== changePasswordPath &&
    Boolean(matchedNavItem?.requiredPermissions) &&
    !hasAnyPermission(user, matchedNavItem?.requiredPermissions);

  return (
    <DashboardThemeProvider>
      <ToastProvider>
        <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default', color: 'text.primary' }}>
          <Sidebar
            items={visibleNav}
            badge={isAdmin ? 'TENANT ADMIN' : (displayRole || 'WORKSPACE').toUpperCase()}
            showAdminHub={showAdminHub}
            collapsed={collapsed}
            onToggleCollapse={() => setCollapsed((c) => !c)}
            mobileOpen={mobileOpen}
            onMobileClose={() => setMobileOpen(false)}
            userName={user?.name ?? user?.email ?? 'Member'}
            userEmail={user?.email}
            favoritesKey={favoritesKey}
            onLogout={() => logout.mutate()}
          />

          <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <Header
              userName={user?.name ?? user?.email ?? 'Member'}
              userEmail={user?.email}
              userRole={displayRole}
              onMenuClick={() => setMobileOpen(true)}
              onLogout={() => logout.mutate()}
              loggingOut={logout.isPending}
              quickCreateAccess={quickCreateAccess}
            />
            {user?.isDemo && (
              <Box
                sx={{
                  px: 3,
                  py: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 1,
                  bgcolor: 'rgba(245, 158, 11, 0.12)',
                  borderBottom: '1px solid',
                  borderColor: 'divider',
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <TimerOutlinedIcon sx={{ fontSize: 18, color: 'warning.main' }} />
                  <Typography sx={{ fontSize: 13, fontWeight: 600 }}>
                    Demo Session
                    {user.demoExpiresAt ? ` · ${formatRemainingDuration(demoRemainingSeconds)}` : ''}
                  </Typography>
                </Box>
                {user.demoExpiresAt && (
                  <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
                    Expires on {formatExpiryDateTime(user.demoExpiresAt)}
                  </Typography>
                )}
              </Box>
            )}
            <Box component="main" sx={{ flex: 1 }}>
              {blocked ? null : routeDenied ? (
                <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 'calc(100vh - 80px)', px: 3 }}>
                  <Paper
                    variant="outlined"
                    sx={{
                      maxWidth: 460,
                      width: '100%',
                      p: 4,
                      textAlign: 'center',
                      borderRadius: 3,
                      display: 'grid',
                      gap: 1.5,
                      justifyItems: 'center',
                    }}
                  >
                    <Box
                      sx={{
                        width: 48,
                        height: 48,
                        borderRadius: '50%',
                        bgcolor: 'error.main',
                        color: 'error.contrastText',
                        display: 'grid',
                        placeItems: 'center',
                      }}
                    >
                      <LockOutlinedIcon />
                    </Box>
                    <Typography variant="h6" sx={{ fontWeight: 700 }}>
                      Access Denied
                    </Typography>
                    <Typography sx={{ fontSize: 13.5, color: 'text.secondary' }}>
                      Your role ({displayRole}) does not have permission to view{' '}
                      <strong>{matchedNavItem?.label ?? 'this page'}</strong>.
                    </Typography>
                    <Button
                      variant="contained"
                      onClick={() => router.replace(tenantRoute(ownSlug, 'dashboard'))}
                      sx={{ mt: 1, textTransform: 'none', fontWeight: 600 }}
                    >
                      Back to Dashboard
                    </Button>
                  </Paper>
                </Box>
              ) : (
                children
              )}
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