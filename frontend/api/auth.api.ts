import { apiClient, localClient } from '@/lib/axios';
import { ENDPOINTS, LOCAL_ENDPOINTS } from './endpoints';
import type { AuthUser, LoginRequest, LoginResponse } from '@/features/super_admin/auth/types/auth.types';

export async function superAdminLogin(payload: LoginRequest): Promise<LoginResponse> {
  const { data } = await localClient.post<LoginResponse>(LOCAL_ENDPOINTS.login, payload);
  return data;
}

export async function logout(): Promise<void> {
  await localClient.post(LOCAL_ENDPOINTS.logout);
}

export async function getMe(): Promise<AuthUser> {
  const { data } = await apiClient.get<AuthUser>(ENDPOINTS.auth.me);
  return data;
}