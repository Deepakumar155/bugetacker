import axios from 'axios';

// FastAPI calls (Next proxy '/backend' vazhiyaa, cookie -> Bearer token)
export const apiClient = axios.create({
  baseURL: '/backend',
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json' },
});

// Next.js route handlers (login / logout)
export const localClient = axios.create({
  baseURL: 'http://localhost:8000',
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json' },
});

// Token expire / thappu aana: andha portal-oda cookie clear panni, andha portal login-ku anuppum
let redirecting = false;
apiClient.interceptors.response.use(
  (res) => res,
  async (error) => {
    if (axios.isAxiosError(error) && error.response?.status === 401 && typeof window !== 'undefined' && !redirecting) {
      redirecting = true;
      const isTenantPortal = window.location.pathname.startsWith('/admin');
      await fetch(isTenantPortal ? '/api/auth/tenant-logout' : '/api/auth/logout', { method: 'POST' }).catch(
        () => undefined,
      );
      window.location.href = isTenantPortal ? '/admin/login' : '/super-admin/login';
    }
    return Promise.reject(error);
  },
);

export function getErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) return 'Cannot reach the server. Check your connection and try again.';
    const detail = error.response.data?.detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg);
    if (error.response.status === 401) return 'Invalid email or password.';
    if (error.response.status === 429) return 'Too many attempts. Please wait a moment and try again.';
    return fallback;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}