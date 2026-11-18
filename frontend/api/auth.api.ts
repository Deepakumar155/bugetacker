
import { apiClient, localClient } from '@/lib/axios';
import { ENDPOINTS, LOCAL_ENDPOINTS } from './endpoints';
import type {
  AuthUser,
  LoginRequest,
  LoginResponse,
} from '@/features/super-admin/auth/types/auth.types';


// The Next.js route calls FastAPI and stores the JWT in an HTTP-only cookie.
export async function superAdminLogin(
  payload: LoginRequest
): Promise<LoginResponse> {
  const { data } = await localClient.post<LoginResponse>(
    LOCAL_ENDPOINTS.login,
    payload
  );

  return data;
}

// Logout through the Next.js API route.
// The route should clear the authentication cookie.
export async function logout(): Promise<void> {
  await localClient.post(LOCAL_ENDPOINTS.logout);
}

// Get the currently logged-in Super Admin.
// Requires the FastAPI /superadmin/auth/me endpoint to be implemented.
export async function getMe(): Promise<AuthUser> {
  const { data } = await apiClient.get<AuthUser>(ENDPOINTS.auth.me);

  return data;
}





//___________dummy login________________

// import { apiClient, localClient } from '@/lib/axios';
// import { ENDPOINTS, LOCAL_ENDPOINTS } from './endpoints';
// import type { AuthUser, LoginRequest, LoginResponse } from '@/features/super-admin/auth/types/auth.types';

// const IS_MOCK = process.env.NEXT_PUBLIC_MOCK_LOGIN === 'true';

// export async function superAdminLogin(payload: LoginRequest): Promise<LoginResponse> {
//   const { data } = await localClient.post<LoginResponse>(LOCAL_ENDPOINTS.login, payload);
//   return data;
// }

// export async function logout(): Promise<void> {
//   await localClient.post(LOCAL_ENDPOINTS.logout);
// }

// export async function getMe(): Promise<AuthUser> {
//   if (IS_MOCK) {
//     return { id: '1', name: 'Super Admin', email: 'admin@inaivia.com', role: 'super_admin' };
//   }
//   const { data } = await apiClient.get<AuthUser>(ENDPOINTS.auth.me);
//   return data;
// }
