
import { NextResponse } from 'next/server';

const LOGIN_PATH = '/superadmin/auth/login';

export async function POST(req: Request) {
  try {
    const { email, password } = await req.json();

    if (!email || !password) {
      return NextResponse.json(
        { detail: 'Email and password are required' },
        { status: 400 }
      );
    }

    const backendUrl = process.env.BACKEND_URL;

    if (!backendUrl) {
      return NextResponse.json(
        { detail: 'Backend URL is not configured' },
        { status: 500 }
      );
    }

    // Call FastAPI login endpoint
    let res: Response;

    try {
      res = await fetch(`${backendUrl}${LOGIN_PATH}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
        cache: 'no-store',
      });
    } catch {
      return NextResponse.json(
        { detail: 'Cannot reach the backend server. Please try again.' },
        { status: 502 }
      );
    }

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      return NextResponse.json(
        {
          detail:
            typeof data.detail === 'string'
              ? data.detail
              : 'Invalid email or password',
        },
        { status: res.status }
      );
    }

    const token = data.access_token;

    if (!token) {
      return NextResponse.json(
        { detail: 'Login response does not contain an access token' },
        { status: 500 }
      );
    }

    // Store JWT in HTTP-only cookie
    const response = NextResponse.json({
      success: true,
      username: data.username,
      role: data.role,
    });

    response.cookies.set('access_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 30 * 60, // Match backend JWT expiry: 30 minutes
    });

    return response;

  } catch {
    return NextResponse.json(
      { detail: 'An unexpected error occurred during login' },
      { status: 500 }
    );
  }
}




//_______________dummy login ___________________


// import { NextResponse } from 'next/server';

// const LOGIN_PATH = '/superadmin/auth/login';

// // Dummy credentials (NEXT_PUBLIC_MOCK_LOGIN=true irukkumbodhu mattum work aagum)
// const MOCK_EMAIL = 'admin@inaivia.com';
// const MOCK_PASSWORD = 'admin@123';

// export async function POST(req: Request) {
//   const { email, password } = await req.json();

//   // ---------- DUMMY LOGIN ----------
//   if (process.env.NEXT_PUBLIC_MOCK_LOGIN === 'true' && process.env.NODE_ENV !== 'production') {
//     if (email === MOCK_EMAIL && password === MOCK_PASSWORD) {
//       const mock = NextResponse.json({ success: true });
//       mock.cookies.set('access_token', 'mock-token', {
//         httpOnly: true,
//         sameSite: 'lax',
//         path: '/',
//         maxAge: 60 * 60,
//       });
//       return mock;
//     }
//     return NextResponse.json({ detail: 'Invalid email or password' }, { status: 401 });
//   }

//   // ---------- REAL BACKEND LOGIN ----------
//   let res: Response;
//   try {
//     res = await fetch(`${process.env.BACKEND_URL}${LOGIN_PATH}`, {
//       method: 'POST',
//       headers: { 'Content-Type': 'application/json' },
//       body: JSON.stringify({ email, password }),
//     });
//   } catch {
//     return NextResponse.json({ detail: 'Cannot reach the server. Try again later.' }, { status: 502 });
//   }

//   const data = await res.json().catch(() => ({}));

//   if (!res.ok) {
//     return NextResponse.json(
//       { detail: typeof data.detail === 'string' ? data.detail : 'Invalid email or password' },
//       { status: res.status },
//     );
//   }

//   const token = data.access_token;
//   if (!token) {
//     return NextResponse.json({ detail: 'Login response has no token' }, { status: 500 });
//   }

//   const response = NextResponse.json({ success: true });
//   response.cookies.set('access_token', token, {
//     httpOnly: true,
//     secure: process.env.NODE_ENV === 'production',
//     sameSite: 'lax',
//     path: '/',
//     maxAge: 60 * 60,
//   });
//   return response;
// }