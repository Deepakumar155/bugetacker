import { NextResponse } from 'next/server';

const LOGIN_PATH = '/superadmin/auth/login';

export async function POST(req: Request) {
  const { email, password } = await req.json();

  let res: Response;
  try {
    res = await fetch(`${process.env.BACKEND_URL}${LOGIN_PATH}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
  } catch {
    return NextResponse.json({ detail: 'Cannot reach the server. Try again later.' }, { status: 502 });
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    return NextResponse.json(
      { detail: typeof data.detail === 'string' ? data.detail : 'Invalid email or password' },
      { status: res.status },
    );
  }

  const token = data.access_token;
  if (!token) {
    return NextResponse.json({ detail: 'Login response has no token' }, { status: 500 });
  }

  const response = NextResponse.json({ success: true });
  response.cookies.set('access_token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60,
  });
  return response;
}