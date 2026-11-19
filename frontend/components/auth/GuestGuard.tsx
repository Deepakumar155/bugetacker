'use client';

import { ReactNode, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getToken, type Portal } from '@/lib/token-storage';

interface GuestGuardProps {
  portal: Portal;
  redirectTo: string;
  children: ReactNode;
}

export default function GuestGuard({ portal, redirectTo, children }: GuestGuardProps) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (getToken(portal)) router.replace(redirectTo);
    else setReady(true);
  }, [portal, redirectTo, router]);

  return ready ? <>{children}</> : null;
}