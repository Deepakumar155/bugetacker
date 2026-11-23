import { api } from '@/lib/api';
import { clearToken } from '@/lib/token-storage';
import { ENDPOINTS } from './endpoints';
import type { AuthUser } from '@/features/super-admin/auth/types/auth.types';
import { unifiedLogin } from './unified-auth.api';

const IS_MOCK = process.env.NEXT_PUBLIC_MOCK_LOGIN === 'true';

export async function superAdminLogin(payload: { email: string; password: string }): Promise<void> {
  const res = await unifiedLogin(payload);
  if (res.portal !== 'superAdmin') {
    throw new Error('Not a platform administrator');
  }
}

export async function logout(): Promise<void> {
  clearToken('superAdmin');
}

export async function getMe(): Promise<AuthUser> {
  if (IS_MOCK) {
    return { id: '1', name: 'Super Admin', email: 'admin@inaivia.com', role: 'super_admin' };
  }
  return api.get<AuthUser>(ENDPOINTS.auth.me);
}
