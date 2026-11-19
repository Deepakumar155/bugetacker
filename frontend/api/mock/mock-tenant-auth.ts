import type { TenantAdminUser } from '@/features/admin/auth/types/auth.types';
import { SEED_ADMIN_PASSWORD, loadAdmins, loadTenants, saveAdmins, type MockTenantAdmin } from './mock-db';
import { hashPassword } from './mock-crypto';

const SESSION_KEY = 'mock_tenant_session_v1';
const delay = (ms = 400) => new Promise((r) => setTimeout(r, ms));

async function passwordMatches(account: MockTenantAdmin, password: string): Promise<boolean> {
  if (account.isSeed) return password === SEED_ADMIN_PASSWORD;
  return !!account.passwordHash && account.passwordHash === (await hashPassword(account.email, password));
}

export async function mockTenantLogin(email: string, password: string): Promise<TenantAdminUser> {
  await delay();

  const account = loadAdmins().find((a) => a.email.toLowerCase() === email.trim().toLowerCase());
  if (!account || !(await passwordMatches(account, password))) throw new Error('Invalid email or password.');

  const tenant = loadTenants().find((t) => t.id === account.tenantId);
  if (!tenant) throw new Error('Organization not found.');
  if (!tenant.isActive) {
    throw new Error('Your organization is inactive. Please contact the platform administrator.');
  }

  // Session-la ungaloda tenant details mattum
  const user: TenantAdminUser = {
    id: `admin-${tenant.id}`,
    name: `${account.firstName} ${account.lastName}`.trim(),
    email: account.email,
    role: 'admin',
    tenantId: tenant.id,
    tenantName: tenant.name,
    tenantSlug: tenant.slug,
    mustResetPassword: account.requirePasswordReset,
  };
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  return user;
}

export async function mockChangeTenantPassword(currentPassword: string, newPassword: string): Promise<void> {
  await delay();

  const session = mockGetTenantSession();
  if (!session) throw new Error('Session expired. Please sign in again.');

  const admins = loadAdmins();
  const index = admins.findIndex((a) => a.email.toLowerCase() === session.email.toLowerCase());
  if (index === -1) throw new Error('Account not found.');
  if (!(await passwordMatches(admins[index], currentPassword))) throw new Error('Current password is incorrect.');

  admins[index] = {
    ...admins[index],
    isSeed: false,
    passwordHash: await hashPassword(admins[index].email, newPassword),
    requirePasswordReset: false,
  };
  saveAdmins(admins);
  window.localStorage.setItem(SESSION_KEY, JSON.stringify({ ...session, mustResetPassword: false }));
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