'use client';

import { ReactNode, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getToken, type Portal } from '@/lib/token-storage';

interface AuthGuardProps {
  portal: Portal;
  loginPath: string;
  children: ReactNode;
}

export default function AuthGuard({ portal, loginPath, children }: AuthGuardProps) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (getToken(portal)) setReady(true);
    else router.replace(loginPath);
  }, [portal, loginPath, router]);

  return ready ? <>{children}</> : null;
}