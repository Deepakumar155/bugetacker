import { NextResponse } from 'next/server';

const TENANT_LOGIN_PATH = '/tenant/auth/login'; // Swagger path (BACKEND_URL kku apram)
const COOKIE_NAME = 'tenant_access_token';

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: 60 * 60, // backend JWT expiry oda match pannunga
};

export async function POST(req: Request) {
  const body = await req.json();

  // ---------- MOCK (dev mattum): credentials browser-la already verify aagiduchu ----------
  if (body.mock === true && process.env.NEXT_PUBLIC_MOCK_API === 'true' && process.env.NODE_ENV !== 'production') {
    const mock = NextResponse.json({ success: true });
    mock.cookies.set(COOKIE_NAME, 'mock-token', cookieOptions);
    return mock;
  }

  // ---------- REAL BACKEND ----------
  const { email, password } = body;

  let res: Response;
  try {
    res = await fetch(`${process.env.BACKEND_URL}${TENANT_LOGIN_PATH}`, {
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

  const token = data.access_token; // token peyar veru na inga maathunga
  if (!token) {
    return NextResponse.json({ detail: 'Login response has no token' }, { status: 500 });
  }

  const response = NextResponse.json({ success: true });
  response.cookies.set(COOKIE_NAME, token, cookieOptions);
  return response;
}