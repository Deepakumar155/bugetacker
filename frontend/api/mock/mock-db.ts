import { PLAN_MODULES } from '@/config/plan-modules';
import type { CreatePlanValues } from '@/features/super-admin/plans/schemas/plan.schema';
import type { PlanItem } from '@/features/super-admin/plans/types/plan.types';
import type { CreateTenantValues } from '@/features/super-admin/tenants/schemas/tenant.schema';
import type {
  Plan,
  Tenant,
  TenantListParams,
  TenantListResult,
  TenantStats,
} from '@/features/super-admin/tenants/types/tenants.types';
import { hashPassword } from './mock-crypto';
import type { EditTenantValues } from '@/features/super-admin/tenants/schemas/edit-tenant.schema';
const TENANTS_KEY = 'mock_tenants_v1';
const PLANS_KEY = 'mock_plans_v1';
const ALL_MODULES = PLAN_MODULES.map((m) => m.key);

const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));

function read<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    /* ignore */
  }
  return fallback;
}

function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

// ---------------- Seed plans ----------------
type SeedPlan = Pick<
  PlanItem,
  'id' | 'name' | 'code' | 'pricePerEmployee' | 'basePriceMonthly' | 'basePriceYearly' | 'maxEmployees' | 'maxAdmins' | 'trialDays' | 'displayOrder' | 'modules'
> &
  Partial<Pick<PlanItem, 'isPopular' | 'isCustom'>>;

const seedPlan = (p: SeedPlan): PlanItem => ({
  description: '',
  isPopular: false,
  isCustom: false,
  isActive: true,
  tenantsCount: 0,
  ...p,
});

const SEED_PLANS: PlanItem[] = [
  seedPlan({ id: 'p1', name: 'Free', code: 'free', pricePerEmployee: 0, basePriceMonthly: 0, basePriceYearly: 0, maxEmployees: 5, maxAdmins: 1, trialDays: 0, displayOrder: 1, modules: ['people'] }),
  seedPlan({ id: 'p2', name: 'Starter', code: 'starter', pricePerEmployee: 50, basePriceMonthly: 99, basePriceYearly: 999, maxEmployees: 20, maxAdmins: 2, trialDays: 3, displayOrder: 2, isPopular: true, modules: ['people', 'shifts', 'payroll'] }),
  seedPlan({ id: 'p3', name: 'Business', code: 'business', pricePerEmployee: 99, basePriceMonthly: 999, basePriceYearly: 9999, maxEmployees: 100, maxAdmins: 3, trialDays: 0, displayOrder: 3, modules: ['people', 'shifts', 'payroll', 'acquire'] }),
  seedPlan({ id: 'p4', name: 'Enterprise', code: 'enterprise', pricePerEmployee: 149, basePriceMonthly: 4999, basePriceYearly: 49999, maxEmployees: 1000, maxAdmins: 10, trialDays: 0, displayOrder: 4, isCustom: true, modules: ALL_MODULES }),
  seedPlan({ id: 'p5', name: 'Growth', code: 'growth', pricePerEmployee: 75, basePriceMonthly: 299, basePriceYearly: 2999, maxEmployees: 250, maxAdmins: 5, trialDays: 7, displayOrder: 5, modules: ['people', 'shifts', 'catalyst'] }),
];

// ---------------- Seed tenants ----------------
const planNameOf = (id: string) => SEED_PLANS.find((p) => p.id === id)?.name ?? '-';

const mk = (
  n: number,
  name: string,
  slug: string,
  planId: string,
  users: number,
  max: number,
  email: string,
  isActive: boolean,
  createdAt: string,
): Tenant => ({
  id: `seed-${n}`,
  name,
  slug,
  planId,
  planName: planNameOf(planId),
  usersCount: users,
  maxUsers: max,
  adminEmail: email,
  isActive,
  createdAt,
});

const SEED_TENANTS: Tenant[] = [
  mk(1, 'Marlensoft', 'marlensoft', 'p2', 1, 20, 'admin@marlensoft.com', true, '2026-11-13T09:00:00Z'),

];

const loadPlans = () => read<PlanItem[]>(PLANS_KEY, SEED_PLANS);
export const saveTenants = (tenants: Tenant[]) => write(TENANTS_KEY, tenants);
export const loadTenants = () => read<Tenant[]>(TENANTS_KEY, SEED_TENANTS);
// ---------------- Tenant admin accounts (login credentials, MOCK ONLY: plain text) ----------------
const ADMINS_KEY = 'mock_tenant_admins_v1';
export const SEED_ADMIN_PASSWORD = 'Tenant@123'; // demo (seed) tenants-ku mattum

export interface MockTenantAdmin {
  tenantId: string;
  email: string;
  passwordHash?: string; 
  isSeed?: boolean; 
  firstName: string;
  lastName: string;
  requirePasswordReset: boolean;
}

const SEED_ADMINS: MockTenantAdmin[] = SEED_TENANTS.map((t) => ({
  tenantId: t.id,
  email: t.adminEmail,
  isSeed: true,
  firstName: t.name,
  lastName: 'Admin',
  requirePasswordReset: false,
}));

export const loadAdmins = () => read<MockTenantAdmin[]>(ADMINS_KEY, SEED_ADMINS);
// ---------------- Plans ----------------
export async function mockGetPlanList(): Promise<PlanItem[]> {
  await delay(200);
  const tenants = loadTenants();
  return loadPlans()
    .map((p) => ({ ...p, tenantsCount: tenants.filter((t) => t.planId === p.id).length }))
    .sort((a, b) => a.displayOrder - b.displayOrder);
}

export async function mockGetPlanOptions(): Promise<Plan[]> {
  await delay(150);
  return loadPlans()
    .filter((p) => p.isActive)
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((p) => ({ id: p.id, name: p.name, maxUsers: p.maxEmployees }));
}

export async function mockCreatePlan(v: CreatePlanValues): Promise<void> {
  await delay(400);
  const list = loadPlans();

  if (list.some((p) => p.code === v.code.trim())) throw new Error('Plan code already exists. Try another one.');
  if (list.some((p) => p.name.toLowerCase() === v.name.trim().toLowerCase())) throw new Error('A plan with this name already exists.');

  const plan: PlanItem = {
    id: `plan-${Date.now()}`,
    name: v.name.trim(),
    code: v.code.trim(),
    description: v.description?.trim() ?? '',
    pricePerEmployee: Number(v.pricePerEmployee),
    basePriceMonthly: Number(v.basePriceMonthly),
    basePriceYearly: Number(v.basePriceYearly),
    maxEmployees: Number(v.maxEmployees),
    maxAdmins: Number(v.maxAdmins),
    trialDays: Number(v.trialDays),
    displayOrder: Number(v.displayOrder),
    isPopular: v.isPopular,
    isCustom: v.isCustom,
    isActive: true,
    modules: v.modules,
    tenantsCount: 0,
  };
  write(PLANS_KEY, [plan, ...list]);
}

export async function mockUpdatePlanStatus(id: string, isActive: boolean): Promise<void> {
  await delay(200);
  write(PLANS_KEY, loadPlans().map((p) => (p.id === id ? { ...p, isActive } : p)));
}

// ---------------- Tenants ----------------
export async function mockGetTenants(params: TenantListParams): Promise<TenantListResult> {
  await delay();
  const q = params.search.trim().toLowerCase();

  const filtered = loadTenants()
    .filter((t) => {
      const matchSearch = !q || [t.name, t.slug, t.adminEmail].some((v) => v.toLowerCase().includes(q));
      const matchPlan = params.planId === 'all' || t.planId === params.planId;
      const matchStatus = params.status === 'all' || (params.status === 'active' ? t.isActive : !t.isActive);
      return matchSearch && matchPlan && matchStatus;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const start = (params.page - 1) * params.limit;
  return { items: filtered.slice(start, start + params.limit), total: filtered.length };
}

export async function mockGetStats(): Promise<TenantStats> {
  await delay(150);
  const list = loadTenants();
  const active = list.filter((t) => t.isActive).length;

  const byPlan = new Map<string, number>();
  list.forEach((t) => byPlan.set(t.planName, (byPlan.get(t.planName) ?? 0) + 1));

  return {
    totalTenants: list.length,
    activeTenants: active,
    inactiveTenants: list.length - active,
    totalUsers: list.reduce((sum, t) => sum + t.usersCount, 0),
    tenantsByPlan: Array.from(byPlan, ([name, count]) => ({ name, count })),
  };
}

export async function mockCreateTenant(v: CreateTenantValues): Promise<void> {
  await delay(400);
  const list = loadTenants();

  const slug = (v.slug ?? '').trim();
  const adminEmail = (v.adminEmail ?? '').trim().toLowerCase();
  const name = (v.name ?? '').trim();
  const adminFirstName = (v.adminFirstName ?? '').trim();
  const adminLastName = (v.adminLastName ?? '').trim();

  if (list.some((t) => t.slug === slug)) throw new Error('Slug already exists. Try another one.');
  if (list.some((t) => t.adminEmail.toLowerCase() === adminEmail)) {
    throw new Error('Admin email already in use.');
  }

  const plan = loadPlans().find((p) => p.id === v.planId);
  if (!plan) throw new Error('Selected plan no longer exists.');

  const tenant: Tenant = {
    id: `t-${Date.now()}`,
    name,
    slug,
    planId: plan.id,
    planName: plan.name,
    usersCount: 1,
    maxUsers: Number(v.maxEmployees),
    adminEmail,
    adminPhone: v.adminPhone?.trim() ?? '',     
    domain: v.domain?.trim() ?? '',             
    industry: v.industry?.trim() ?? '',         
    maxAdmins: Number(v.maxAdmins),
    isActive: true,
    createdAt: new Date().toISOString(),
  };
  write(TENANTS_KEY, [tenant, ...list]);
    write(ADMINS_KEY, [
    {
      tenantId: tenant.id,
      email: tenant.adminEmail,
      passwordHash: await hashPassword(tenant.adminEmail, v.temporaryPassword ?? ''),
      firstName: adminFirstName,
      lastName: adminLastName,
      requirePasswordReset: v.requirePasswordReset ?? false,
    },
    ...loadAdmins(),
  ]);
}
export const saveAdmins = (admins: MockTenantAdmin[]) => write(ADMINS_KEY, admins);

export async function mockUpdateStatus(id: string, isActive: boolean): Promise<void> {
  await delay(200);
  write(TENANTS_KEY, loadTenants().map((t) => (t.id === id ? { ...t, isActive } : t)));
}
export async function mockUpdateTenant(id: string, v: EditTenantValues): Promise<void> {
  await delay(400);
  const list = loadTenants();
  if (!list.some((t) => t.id === id)) throw new Error('Tenant not found.');

  const email = v.adminEmail.trim();
  if (list.some((t) => t.id !== id && t.adminEmail.toLowerCase() === email.toLowerCase())) {
    throw new Error('Admin email already in use.');
  }
  const plan = loadPlans().find((p) => p.id === v.planId);
  if (!plan) throw new Error('Selected plan no longer exists.');

  write(
    TENANTS_KEY,
    list.map((t) =>
      t.id === id
        ? {
            ...t,
            name: v.name.trim(),
            adminEmail: email,
            adminPhone: v.adminPhone?.trim() ?? '',
            industry: v.industry?.trim() ?? '',
            domain: v.domain?.trim() ?? '',
            planId: plan.id,
            planName: plan.name,
            maxUsers: Number(v.maxEmployees),
            maxAdmins: Number(v.maxAdmins),
            isActive: v.status === 'active',
          }
        : t,
    ),
  );
  // admin login email-um maaranum
  write(ADMINS_KEY, loadAdmins().map((a) => (a.tenantId === id ? { ...a, email } : a)));
}

export async function mockResetAdminPassword(tenantId: string, password: string, requirePasswordReset: boolean): Promise<void> {
  await delay(300);
  const admins = loadAdmins();
  if (!admins.some((a) => a.tenantId === tenantId)) throw new Error('Tenant admin not found.');
  write(ADMINS_KEY, admins.map((a) => (a.tenantId === tenantId ? { ...a, password, requirePasswordReset } : a)));
}