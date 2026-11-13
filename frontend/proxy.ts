import { NextResponse, type NextRequest } from 'next/server';

const LOGIN = '/super-admin/login';
const DASHBOARD = '/super-admin/dashboard';

export function proxy(req: NextRequest) {
  const token = req.cookies.get('access_token')?.value;
  const { pathname } = req.nextUrl;

  if (!token && pathname.startsWith('/super-admin') && pathname !== LOGIN) {
    return NextResponse.redirect(new URL(LOGIN, req.url));
  }
  if (token && pathname === LOGIN) {
    return NextResponse.redirect(new URL(DASHBOARD, req.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ['/super-admin/:path*'] };