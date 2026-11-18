import { apiClient } from '@/lib/axios';
import { ENDPOINTS } from './endpoints';
import { mockCreatePlan, mockGetPlanList, mockGetPlanOptions, mockUpdatePlanStatus } from './mock/mock-db';
import type { CreatePlanValues } from '@/features/super-admin/plans/schemas/plan.schema';
import type { PlanItem } from '@/features/super-admin/plans/types/plan.types';
import type { Plan } from '@/features/super-admin/tenants/types/tenants.types';

const MOCK = process.env.NEXT_PUBLIC_MOCK_API === 'true';

// ---- Backend response shape (Swagger-oda match pannunga) ----
interface RawPlan {
  id: string | number;
  name: string;
  code: string;
  description?: string | null;
  price_per_employee?: number | string;
  base_price_monthly?: number | string;
  base_price_yearly?: number | string;
  max_employees?: number;
  max_admins?: number;
  trial_days?: number;
  display_order?: number;
  is_popular?: boolean;
  is_custom?: boolean;
  is_active?: boolean;
  modules?: string[];
  tenants_count?: number;
}
interface RawPlanList {
  items?: RawPlan[];
  data?: RawPlan[];
}

function toPlan(r: RawPlan): PlanItem {
  return {
    id: String(r.id),
    name: r.name,
    code: r.code,
    description: r.description ?? '',
    pricePerEmployee: Number(r.price_per_employee ?? 0),
    basePriceMonthly: Number(r.base_price_monthly ?? 0),
    basePriceYearly: Number(r.base_price_yearly ?? 0),
    maxEmployees: r.max_employees ?? 0,
    maxAdmins: r.max_admins ?? 0,
    trialDays: r.trial_days ?? 0,
    displayOrder: r.display_order ?? 0,
    isPopular: r.is_popular ?? false,
    isCustom: r.is_custom ?? false,
    isActive: r.is_active ?? true,
    modules: r.modules ?? [],
    tenantsCount: r.tenants_count ?? 0,
  };
}

async function fetchPlans(): Promise<PlanItem[]> {
  const { data } = await apiClient.get<RawPlan[] | RawPlanList>(ENDPOINTS.plans.list);
  const list = Array.isArray(data) ? data : (data.items ?? data.data ?? []);
  return list.map(toPlan);
}

// Plans page table
export async function getPlanList(): Promise<PlanItem[]> {
  if (MOCK) return mockGetPlanList();
  return fetchPlans();
}

// Tenant create modal dropdown (active plans mattum)
export async function getPlans(): Promise<Plan[]> {
  if (MOCK) return mockGetPlanOptions();
  const list = await fetchPlans();
  return list.filter((p) => p.isActive).map((p) => ({ id: p.id, name: p.name, maxUsers: p.maxEmployees }));
}

export async function createPlan(v: CreatePlanValues): Promise<void> {
  if (MOCK) return mockCreatePlan(v);
  await apiClient.post(ENDPOINTS.plans.list, {
    name: v.name.trim(),
    code: v.code.trim(),
    description: v.description?.trim() || null,
    price_per_employee: Number(v.pricePerEmployee),
    base_price_monthly: Number(v.basePriceMonthly),
    base_price_yearly: Number(v.basePriceYearly),
    max_employees: Number(v.maxEmployees),
    max_admins: Number(v.maxAdmins),
    trial_days: Number(v.trialDays),
    display_order: Number(v.displayOrder),
    is_popular: v.isPopular,
    is_custom: v.isCustom,
    modules: v.modules,
  });
}

export async function updatePlanStatus(id: string, isActive: boolean): Promise<void> {
  if (MOCK) return mockUpdatePlanStatus(id, isActive);
  await apiClient.patch(ENDPOINTS.plans.status(id), { is_active: isActive });
}