import type { TenantAdminUser } from '@/features/admin/auth/types/auth.types';
import { loadAdmins, loadTenants } from './mock-db';

const SESSION_KEY = 'mock_tenant_session_v1';
const delay = (ms = 400) => new Promise((r) => setTimeout(r, ms));

// Tenant create panna podhu kudutha email + temporary password-a verify pannum
export async function mockTenantLogin(email: string, password: string): Promise<TenantAdminUser> {
  await delay();

  const account = loadAdmins().find((a) => a.email.toLowerCase() === email.trim().toLowerCase());
  if (!account || account.password !== password) throw new Error('Invalid email or password.');

  const tenant = loadTenants().find((t) => t.id === account.tenantId);
  if (!tenant) throw new Error('Organization not found.');
  if (!tenant.isActive) {
    throw new Error('Your organization is inactive. Please contact the platform administrator.');
  }

  const user: TenantAdminUser = {
    id: `admin-${tenant.id}`,
    name: `${account.firstName} ${account.lastName}`.trim(),
    email: account.email,
    role: 'admin',
    tenantId: tenant.id,
    tenantName: tenant.name,
  };
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  return user;
}

export function mockGetTenantSession(): TenantAdminUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as TenantAdminUser) : null;
  } catch {
    return null;
  }
}

export function mockClearTenantSession(): void {
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}