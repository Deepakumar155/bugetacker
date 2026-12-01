import { api } from '@/lib/api';
import { ENDPOINTS } from './endpoints';

import type {
  TenantSubscription,
  UpdateSubscriptionRequest,
  CreateTrialRequest,
  SubscriptionStatus,
} from '@/features/super-admin/tenants/types/subscription.types';

export async function getTenantSubscription(
  tenantId: string,
): Promise<TenantSubscription> {
  return api.get<TenantSubscription>(
    ENDPOINTS.subscriptions.tenant(tenantId),
  );
}

export async function updateTenantSubscription(
  tenantId: string,
  values: UpdateSubscriptionRequest,
): Promise<TenantSubscription> {
  return api.put<TenantSubscription>(
    ENDPOINTS.subscriptions.tenant(tenantId),
    values,
  );
}

export async function startTenantTrial(
  tenantId: string,
  values: CreateTrialRequest,
): Promise<TenantSubscription> {
  return api.post<TenantSubscription>(
    ENDPOINTS.subscriptions.trial(tenantId),
    values,
  );
}

export async function updateTenantSubscriptionStatus(
  tenantId: string,
  status: SubscriptionStatus,
): Promise<TenantSubscription> {
  return api.patch<TenantSubscription>(
    `${ENDPOINTS.subscriptions.status(tenantId)}?subscription_status=${status}`,
  );
}