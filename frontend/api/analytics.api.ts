import { api } from '@/lib/api';
import { ENDPOINTS } from './endpoints';

export interface AnalyticsFilterParams {
  project_id?: string;
  days?: number;
}

export async function getAnalyticsOverview(params?: AnalyticsFilterParams) {
  const query = new URLSearchParams();
  if (params?.project_id) query.set('project_id', params.project_id);
  if (params?.days) query.set('days', String(params.days));

  const qs = query.toString() ? `?${query.toString()}` : '';
  return api.get(`${ENDPOINTS.analytics.overview}${qs}`);
}
