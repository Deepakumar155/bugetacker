import axios from 'axios';

// FastAPI calls (Next proxy '/backend' vazhiyaa, cookie automatic)
export const apiClient = axios.create({
  baseURL: '/backend',
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json' },
});

// Next.js route handlers (login / logout)
export const localClient = axios.create({
  baseURL: '/api',
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json' },
});

// Token expire / thappu aana: cookie clear panni login ku anuppum
let redirecting = false;
apiClient.interceptors.response.use(
  (res) => res,
  async (error) => {
    if (axios.isAxiosError(error) && error.response?.status === 401 && typeof window !== 'undefined' && !redirecting) {
      redirecting = true;
      await fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
      window.location.href = '/super-admin/login';
    }
    return Promise.reject(error);
  },
);

export function getErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) return 'Cannot reach the server. Check your connection and try again.';
    const detail = error.response.data?.detail;
    if (typeof detail === 'string') return detail;
    if (error.response.status === 401) return 'Invalid username or password.';
    if (error.response.status === 429) return 'Too many attempts. Please wait a moment and try again.';
  }
  return fallback;
}