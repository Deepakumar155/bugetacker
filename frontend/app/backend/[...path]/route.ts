import { NextRequest, NextResponse } from 'next/server';

async function handler(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const url = `${process.env.BACKEND_URL}/${path.join('/')}${req.nextUrl.search}`;

  // /backend/superadmin/... -> super admin token, matha ellam -> tenant token
  const cookieName = path[0] === 'superadmin' ? 'access_token' : 'tenant_access_token';
  const token = req.cookies.get(cookieName)?.value;

  const headers: Record<string, string> = {};
  const contentType = req.headers.get('content-type');
  if (contentType) headers['content-type'] = contentType;
  if (token) headers['authorization'] = `Bearer ${token}`;

  const hasBody = !['GET', 'HEAD'].includes(req.method);

  let upstream: Response;
  try {
    upstream = await fetch(url, {
      method: req.method,
      headers,
      body: hasBody ? await req.text() : undefined,
      cache: 'no-store',
    });
  } catch {
    return NextResponse.json({ detail: 'Cannot reach the server.' }, { status: 502 });
  }

  const text = await upstream.text();
  return new NextResponse(upstream.status === 204 ? null : text, {
    status: upstream.status,
    headers: { 'content-type': upstream.headers.get('content-type') ?? 'application/json' },
  });
}

export { handler as GET, handler as POST, handler as PUT, handler as PATCH, handler as DELETE };