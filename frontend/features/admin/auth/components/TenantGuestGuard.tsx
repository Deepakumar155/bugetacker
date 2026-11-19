'use client';

import { ReactNode, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clearToken, getTenantSlug, getToken } from '@/lib/token-storage';
import { tenantRoute } from '@/lib/tenant-path';

export default function TenantGuestGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const token = getToken('tenant');
    const slug = getTenantSlug();

    if (token && slug) {
      router.replace(tenantRoute(slug, 'dashboard'));
      return;
    }
    if (token) clearToken('tenant'); // slug illaadha pazhaya session
    setReady(true);
  }, [router]);

  return ready ? <>{children}</> : null;
}