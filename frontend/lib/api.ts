import type { AxiosRequestConfig } from 'axios';
import { apiClient } from './axios';

export const api = {
  get: async <T>(url: string, config?: AxiosRequestConfig): Promise<T> =>
    (await apiClient.get<T>(url, config)).data,

  post: async <T = void, B = unknown>(url: string, body?: B, config?: AxiosRequestConfig): Promise<T> =>
    (await apiClient.post<T>(url, body, config)).data,

  put: async <T = void, B = unknown>(url: string, body?: B, config?: AxiosRequestConfig): Promise<T> =>
    (await apiClient.put<T>(url, body, config)).data,

  patch: async <T = void, B = unknown>(url: string, body?: B, config?: AxiosRequestConfig): Promise<T> =>
    (await apiClient.patch<T>(url, body, config)).data,

  delete: async <T = void>(url: string, config?: AxiosRequestConfig): Promise<T> =>
    (await apiClient.delete<T>(url, config)).data,
};