import { apiClient, localClient } from '@/lib/axios';
import { ENDPOINTS, LOCAL_ENDPOINTS } from './endpoints';
import { mockClearTenantSession, mockGetTenantSession, mockTenantLogin } from './mock/mock-tenant-auth';
import type { LoginFormValues } from '@/components/auth/login.schema';
import type { TenantAdminUser, TenantLoginResponse } from '@/features/admin/auth/types/auth.types';

const MOCK = process.env.NEXT_PUBLIC_MOCK_API === 'true';

// Backend /tenant/auth/me response shape (Swagger-oda match pannunga)
interface RawTenantUser {
  id: string | number;
  name?: string;
  first_name?: string;
  last_name?: string;
  email: string;
  role?: string;
  tenant_id?: string | number;
  tenant_name?: string;
}

export async function tenantLogin(payload: LoginFormValues): Promise<TenantLoginResponse> {
  if (MOCK) {
    // 1. browser-la mock database-la credentials verify
    const user = await mockTenantLogin(payload.email, payload.password);
    // 2. server cookie set pannum
    const { data } = await localClient.post<TenantLoginResponse>(LOCAL_ENDPOINTS.tenantLogin, {
      mock: true,
      email: user.email,
    });
    return data;
  }

  const { data } = await localClient.post<TenantLoginResponse>(LOCAL_ENDPOINTS.tenantLogin, payload);
  return data;
}

export async function tenantLogout(): Promise<void> {
  if (MOCK) mockClearTenantSession();
  await localClient.post(LOCAL_ENDPOINTS.tenantLogout);
}

export async function getTenantMe(): Promise<TenantAdminUser> {
  if (MOCK) {
    return (
      mockGetTenantSession() ?? {
        id: '0',
        name: 'Admin',
        email: '',
        role: 'admin',
        tenantId: '',
        tenantName: 'Your organization',
      }
    );
  }

  const { data } = await apiClient.get<RawTenantUser>(ENDPOINTS.tenantAuth.me);
  return {
    id: String(data.id),
    name: data.name ?? ([data.first_name, data.last_name].filter(Boolean).join(' ') || data.email),
    email: data.email,
    role: data.role ?? 'admin',
    tenantId: String(data.tenant_id ?? ''),
    tenantName: data.tenant_name ?? '',
  };
}