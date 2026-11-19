import { api } from '@/lib/api';
import { clearToken, setTenantSlug, setToken } from '@/lib/token-storage';
import { ENDPOINTS } from './endpoints';
import { mockTenantLogin } from './mock/mock-tenant-auth';
import type { LoginFormValues } from '@/components/auth/login.schema';
import type { TenantAdminUser } from '@/features/admin/auth/types/auth.types';

const MOCK_LOGIN = process.env.NEXT_PUBLIC_MOCK_LOGIN === 'true';
const MOCK_SUPER_ADMIN_EMAIL = 'admin@inaivia.com';
const MOCK_SUPER_ADMIN_PASSWORD = 'admin@123';

export type UnifiedLoginResult =
  | { portal: 'superAdmin' }
  | { portal: 'tenant'; tenantSlug: string; mustResetPassword: boolean };

interface LoginApiResponse {
  access_token: string;
  token_type: string;
  tenant_slug?: string;
  must_reset_password?: boolean;
  user: {
    id: string;
    username: string;
    email: string;
    tenant_id: string | null;
    role_id: string;
    is_active: boolean;
    is_platform_admin: boolean;
    is_email_verified: boolean;
  };
}

interface RawCurrentUser {
  id: string | number;
  name?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  role?: string;
  tenant_id?: string | number;
  tenant_name?: string;
  tenant_slug?: string;
  must_reset_password?: boolean;
}

function getTenantSlug(user: RawCurrentUser): string {
  const slug = user.tenant_slug?.trim();
  if (slug) return slug;
  const tenantName = user.tenant_name?.trim();
  if (tenantName) {
    return tenantName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }
  return String(user.tenant_id ?? '').trim();
}

export async function unifiedLogin(payload: LoginFormValues): Promise<UnifiedLoginResult> {
  // Temporary frontend-only login. Replace by setting NEXT_PUBLIC_MOCK_LOGIN=false.
  if (MOCK_LOGIN && process.env.NODE_ENV !== 'production') {
    if (
      payload.email.trim().toLowerCase() === MOCK_SUPER_ADMIN_EMAIL &&
      payload.password === MOCK_SUPER_ADMIN_PASSWORD
    ) {
      clearToken('tenant');
      clearToken('superAdmin');
      setToken('superAdmin', 'mock-platform-admin-token');
      return { portal: 'superAdmin' };
    }

    const tenantUser = await mockTenantLogin(payload.email, payload.password);
    clearToken('superAdmin');
    clearToken('tenant');
    setToken('tenant', 'mock-tenant-admin-token');
    setTenantSlug(tenantUser.tenantSlug);
    return {
      portal: 'tenant',
      tenantSlug: tenantUser.tenantSlug,
      mustResetPassword: !!tenantUser.mustResetPassword,
    };
  }

  // Both platform admins and tenant admins use the same backend login endpoint.
  const response = await api.post<LoginApiResponse>(ENDPOINTS.auth.login, payload);
  if (!response?.access_token) throw new Error('Login response has no access token.');
  const isPlatformAdmin = response.user?.is_platform_admin;

if (typeof isPlatformAdmin !== 'boolean') {
  throw new Error(
    'Login response must include user.is_platform_admin (true or false).'
  );
}

  if (isPlatformAdmin) {
    clearToken('tenant');
    clearToken('superAdmin');
    setToken('superAdmin', response.access_token);
    return { portal: 'superAdmin' };
  }

  clearToken('superAdmin');
  clearToken('tenant');
  setToken('tenant', response.access_token);

  try {
    // Use the same auth token explicitly; /auth/me is not a second login endpoint.
    const currentUser = await api.get<RawCurrentUser>(ENDPOINTS.auth.me, {
      headers: { Authorization: `Bearer ${response.access_token}` },
    });
    const tenantSlug = response.tenant_slug || getTenantSlug(currentUser);
    if (!tenantSlug) throw new Error('Tenant login response is missing tenant_slug.');
    setTenantSlug(tenantSlug);

    const tenantUser: TenantAdminUser = {
      id: String(currentUser.id),
      name:
        currentUser.name ||
        [currentUser.first_name, currentUser.last_name].filter(Boolean).join(' ') ||
        currentUser.email ||
        'Tenant Admin',
      email: currentUser.email || payload.email,
      role: currentUser.role || 'admin',
      tenantId: String(currentUser.tenant_id ?? ''),
      tenantName: currentUser.tenant_name || '',
      tenantSlug,
      mustResetPassword: response.must_reset_password ?? currentUser.must_reset_password ?? false,
    };

    return {
      portal: 'tenant',
      tenantSlug: tenantUser.tenantSlug,
      mustResetPassword: !!tenantUser.mustResetPassword,
    };
  } catch (error) {
    clearToken('tenant');
    throw error;
  }
}
