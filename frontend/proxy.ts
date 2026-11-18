import { NextResponse, type NextRequest } from 'next/server';

const SA_LOGIN = '/super-admin/login';
const SA_DASHBOARD = '/super-admin/dashboard';
const TA_LOGIN = '/admin/login';
const TA_DASHBOARD = '/admin/dashboard';

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const redirect = (to: string) => NextResponse.redirect(new URL(to, req.url));

  // Super admin portal
  if (pathname.startsWith('/super-admin')) {
    const token = req.cookies.get('access_token')?.value;
    if (!token && pathname !== SA_LOGIN) return redirect(SA_LOGIN);
    if (token && pathname === SA_LOGIN) return redirect(SA_DASHBOARD);
  }

  // Tenant admin portal (separate cookie, so rendum onnaa login-la irukkalam)
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    const token = req.cookies.get('tenant_access_token')?.value;
    if (pathname === '/admin') return redirect(token ? TA_DASHBOARD : TA_LOGIN);
    if (!token && pathname !== TA_LOGIN) return redirect(TA_LOGIN);
    if (token && pathname === TA_LOGIN) return redirect(TA_DASHBOARD);
  }

  return NextResponse.next();
}

export const config = { matcher: ['/super-admin/:path*', '/admin/:path*'] };