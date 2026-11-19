import { mockGetTenantSession } from './mock-tenant-auth';

export const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));

export function readStore<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    /* ignore */
  }
  return fallback;
}

export function writeStore(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

export function currentTenantId(): string {
  const id = mockGetTenantSession()?.tenantId;
  if (!id) throw new Error('Session expired. Please sign in again.');
  return id;
}