'use client';

import { ReactNode } from 'react';
import AuthGuard from '@/components/auth/AuthGuard';
import DashboardThemeProvider from '@/providers/DashboardThemeProvider';
import { ToastProvider } from '@/components/feedback/Toast/Toast';
import { ROUTES } from '@/lib/constants';

export default function LegacyAdminLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGuard portal="tenant" loginPath={ROUTES.admin.login}>
      <DashboardThemeProvider>
        <ToastProvider>{children}</ToastProvider>
      </DashboardThemeProvider>
    </AuthGuard>
  );
}
