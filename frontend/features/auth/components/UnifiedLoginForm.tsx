'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import LoginCard from '@/components/auth/LoginCard';
import { getTenantSlug, getToken } from '@/lib/token-storage';
import { ROUTES } from '@/lib/constants';
import { tenantRoute } from '@/lib/tenant-path';
import { useUnifiedLogin } from '../hooks/useUnifiedLogin';

export default function UnifiedLoginForm() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const { login, isLoading, errorMessage, reset } = useUnifiedLogin();

  useEffect(() => {
    const platformToken = getToken('superAdmin');
    const tenantToken = getToken('tenant');
    const tenantSlug = getTenantSlug();

    if (platformToken) {
      router.replace(ROUTES.superAdmin.dashboard);
      return;
    }
    if (tenantToken && tenantSlug) {
      router.replace(tenantRoute(tenantSlug, 'dashboard'));
      return;
    }
    setReady(true);
  }, [router]);

  if (!ready) return null;

  return (
    <LoginCard
      title="Sign In"
      subtitle="Sign in to your INAI Bug Tracker workspace"
      notice="Use your registered administrator credentials. Your access is securely routed to the correct workspace."
      footer="INAI Bug Tracker"
      emailPlaceholder="name@company.com"
      isLoading={isLoading}
      errorMessage={errorMessage}
      onSubmit={login}
      onDismissError={reset}
    />
  );
}
