export interface PlanItem {
  id: string;
  name: string;
  code: string;
  description: string;
  pricePerEmployee: number;
  basePriceMonthly: number;
  basePriceYearly: number;
  maxEmployees: number;
  maxAdmins: number;
  trialDays: number;
  displayOrder: number;
  isPopular: boolean;
  isCustom: boolean;
  isActive: boolean;
  modules: string[]; // module keys (config/plan-modules.ts)
  tenantsCount: number;
}