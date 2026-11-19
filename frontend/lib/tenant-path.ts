export const TENANT_PATH_PREFIX = 'admin-';

export const tenantBase = (slug: string) => `/${TENANT_PATH_PREFIX}${slug}`;

export const tenantRoute = (slug: string, page: string) => `${tenantBase(slug)}/${page}`;

export function slugFromTenantPath(segment?: string): string | null {
  if (!segment || !segment.startsWith(TENANT_PATH_PREFIX)) return null;
  return segment.slice(TENANT_PATH_PREFIX.length) || null;
}