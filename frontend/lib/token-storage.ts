
export type Portal = 'superAdmin' | 'tenant';

const KEYS: Record<Portal, string> = {
  superAdmin: 'sa_access_token',
  tenant: 'tenant_access_token',
};

const TENANT_SLUG_KEY = 'tenant_slug';

export function getToken(portal: Portal): string | null {
  if (typeof window === 'undefined') return null;

  try {
    return window.sessionStorage.getItem(KEYS[portal]) || window.localStorage.getItem(KEYS[portal]);
  } catch {
    return null;
  }
}

export function setToken(portal: Portal, token: string): void {
  if (typeof window === 'undefined') return;

  try {
    window.sessionStorage.setItem(KEYS[portal], token);
    window.localStorage.setItem(KEYS[portal], token);
  } catch {
    /* ignore */
  }
}

export function clearToken(portal: Portal): void {
  if (typeof window === 'undefined') return;

  try {
    window.sessionStorage.removeItem(KEYS[portal]);
    window.localStorage.removeItem(KEYS[portal]);

    if (portal === 'tenant') {
      window.sessionStorage.removeItem(TENANT_SLUG_KEY);
      window.localStorage.removeItem(TENANT_SLUG_KEY);
    }
  } catch {
    /* ignore */
  }
}

export function getTenantSlug(): string | null {
  if (typeof window === 'undefined') return null;

  try {
    return window.sessionStorage.getItem(TENANT_SLUG_KEY) || window.localStorage.getItem(TENANT_SLUG_KEY);
  } catch {
    return null;
  }
}

export function setTenantSlug(slug: string): void {
  if (typeof window === 'undefined') return;

  try {
    window.sessionStorage.setItem(TENANT_SLUG_KEY, slug);
    window.localStorage.setItem(TENANT_SLUG_KEY, slug);
  } catch {
    /* ignore */
  }
}

export function portalFromUrl(url?: string): Portal {
  if (typeof window !== 'undefined') {
    if (window.location.pathname.startsWith('/super-admin')) {
      return 'superAdmin';
    }
  }

  if (url?.startsWith('/superadmin') || url?.startsWith('/tenants') || url?.startsWith('/plans')) {
    return 'superAdmin';
  }
  if (url?.startsWith('/tenant/')) {
    return 'tenant';
  }

  if (typeof window !== 'undefined') {
    if (window.location.pathname.startsWith('/admin')) {
      return 'tenant';
    }
    if (getToken('superAdmin') && !getToken('tenant')) return 'superAdmin';
    if (getToken('tenant') && !getToken('superAdmin')) return 'tenant';
  }

  return 'superAdmin';
}
