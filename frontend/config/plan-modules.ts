export interface PlanModule {
  key: string;
  label: string;
  short: string;
  description: string;
}

export const PLAN_MODULES: PlanModule[] = [
  { key: 'people', label: 'People', short: 'People', description: 'Employee records' },
];

export const ALL_MODULE_KEYS = PLAN_MODULES.map((m) => m.key);

export function getModuleShortName(key: string): string {
  return PLAN_MODULES.find((m) => m.key === key)?.short ?? key;
}