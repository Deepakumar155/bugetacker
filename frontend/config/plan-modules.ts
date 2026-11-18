export interface PlanModule {
  key: string;
  label: string;
  short: string;
  description: string;
}

export const PLAN_MODULES: PlanModule[] = [
  { key: 'people', label: 'People · Core HR', short: 'People', description: 'Employee records, leaves, holidays, letters, policies' },
  { key: 'shifts', label: 'Shifts · Workforce', short: 'Shifts', description: 'Rosters, time tracking, clock-in, overtime' },
  { key: 'payroll', label: 'Payroll · Compliance', short: 'Payroll', description: 'Salary processing, statutory compliance (PF/ESI/TDS), payslips' },
  { key: 'acquire', label: 'Acquire · Recruitment (ATS)', short: 'Acquire', description: 'Job requisitions, candidate pipeline, interviews' },
  { key: 'catalyst', label: 'Catalyst · PMS', short: 'Catalyst', description: 'OKRs, performance appraisals, reviews, goals' },
  { key: 'engage', label: 'Engage · Experience', short: 'Engage', description: 'Surveys, announcements, pulse polls' },
  { key: 'elevate', label: 'Elevate · LMS', short: 'Elevate', description: 'Courses, learning paths, skills matrix' },
  { key: 'biometric', label: 'Biometric Gateway', short: 'Biometric', description: 'Punch logs, biometric terminal integration' },
  { key: 'helpdesk', label: 'Helpdesk Console', short: 'Helpdesk', description: 'Omnichannel ticketing, SLAs, grievance desk' },
];

export const ALL_MODULE_KEYS = PLAN_MODULES.map((m) => m.key);

export function getModuleShortName(key: string): string {
  return PLAN_MODULES.find((m) => m.key === key)?.short ?? key;
}