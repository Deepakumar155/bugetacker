import { api } from '@/lib/api';
import { clearToken, getTenantSlug, setTenantSlug } from '@/lib/token-storage';
import { slugify } from '@/lib/utils';
import { ENDPOINTS } from './endpoints';
import {
  mockChangeTenantPassword,
  mockClearTenantSession,
  mockGetTenantSession,
} from './mock/mock-tenant-auth';
import type { TenantAdminUser } from '@/features/admin/auth/types/auth.types';
import { unifiedLogin } from './unified-auth.api';

const MOCK = process.env.NEXT_PUBLIC_MOCK_API === 'true';

// Backend /tenant/auth/me response shape (Swagger match)
interface RawTenantUser {
  id: string | number;
  name?: string;
  first_name?: string;
  last_name?: string;
  email: string;
  role?: string;
  permissions?: Record<string, boolean>;
  tenant_id?: string | number;
  tenant_name?: string;
  tenant_slug?: string;
  must_reset_password?: boolean;
  is_demo?: boolean;
  demo_expires_at?: string | null;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

function toTenantUser(data: RawTenantUser): TenantAdminUser {
  const tenantName = data.tenant_name ?? '';
  return {
    id: String(data.id),
    name: data.name ?? ([data.first_name, data.last_name].filter(Boolean).join(' ') || data.email),
    email: data.email,
    role: data.role ?? 'member',
    permissions: data.permissions ?? {},
    tenantId: String(data.tenant_id ?? ''),
    tenantName,
    tenantSlug: data.tenant_slug ?? (slugify(tenantName) || String(data.tenant_id ?? '')),
    mustResetPassword: data.must_reset_password ?? false,
    isDemo: data.is_demo ?? false,
    demoExpiresAt: data.demo_expires_at ?? null,
  };
}

export async function tenantLogin(payload: { email: string; password: string }): Promise<{ tenantSlug: string; mustResetPassword: boolean }> {
  const res = await unifiedLogin(payload);
  if (res.portal === 'tenant') {
    return { tenantSlug: res.tenantSlug, mustResetPassword: res.mustResetPassword };
  }
  throw new Error('Not a tenant user');
}

export async function tenantLogout(): Promise<void> {
  if (MOCK) mockClearTenantSession();
  clearToken('tenant');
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
        tenantSlug: getTenantSlug() ?? '',
      }
    );
  }
  return toTenantUser(await api.get<RawTenantUser>(ENDPOINTS.tenantAuth.me));
}

export async function changeTenantPassword(payload: ChangePasswordPayload): Promise<void> {
  if (MOCK) return mockChangeTenantPassword(payload.currentPassword, payload.newPassword);
  await api.post(ENDPOINTS.tenantAuth.changePassword, {
    current_password: payload.currentPassword,
    new_password: payload.newPassword,
  });
}
