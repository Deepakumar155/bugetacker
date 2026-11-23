import axios from 'axios';
import { clearToken, getToken, portalFromUrl } from './token-storage';
import { ROUTES } from './constants';

export const apiClient = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL,
  timeout: 15_000,
  headers: { 'Content-Type': 'application/json' },
});

apiClient.interceptors.request.use((config) => {
  const portal = portalFromUrl(config.url);
  let token = getToken(portal);
  if (!token) {
    token = getToken(portal === 'superAdmin' ? 'tenant' : 'superAdmin');
  }
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let redirecting = false;
apiClient.interceptors.response.use(
  (res) => res,
  (error) => {
    if (axios.isAxiosError(error) && error.response?.status === 401 && typeof window !== 'undefined') {
      const url = error.config?.url ?? '';
      const isAuthFormCall = url.includes('/auth/login') || url.includes('/auth/change-password');
      if (!isAuthFormCall && !redirecting) {
        redirecting = true;
        const portal = portalFromUrl(url);
        clearToken(portal);
        window.location.href = portal === 'superAdmin' ? ROUTES.superAdmin.login : ROUTES.admin.login;
      }
    }
    return Promise.reject(error);
  },
);