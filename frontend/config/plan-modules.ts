export interface PlanModule {
  key: string;
  label: string;
  short: string;
  description: string;
}

export const PLAN_MODULES: PlanModule[] = [
  { key: 'projects', label: 'Projects & Planning', short: 'Projects', description: 'Agile sprints, waterfall milestones, and module planning' },
  { key: 'issues', label: 'Issue & Defect Tracking', short: 'Issues', description: 'Bug tracking, triage, multi-assignee defects, and history' },
  { key: 'test_management', label: 'Test Specification', short: 'Test Cases', description: 'Test suites, test cases, and precondition sequences' },
  { key: 'test_execution', label: 'Test Execution', short: 'Execution', description: 'Test runs, execution cycles, pass/fail logging, and defect logging' },
  { key: 'workflows', label: 'Workflows & Approvals', short: 'Workflows', description: 'Custom workflow lifecycles, states, and multi-step approvals' },
  { key: 'time_tracking', label: 'Time Tracking', short: 'Timesheets', description: 'Work logs, timesheets, and billable time summaries' },
  { key: 'attachments', label: 'Attachments & Storage', short: 'Storage', description: 'Screenshots, logs, and evidence uploads' },
  { key: 'people', label: 'Team Directory', short: 'People', description: 'Team members, departments, and squads' },
  { key: 'roles', label: 'Roles & Access Control', short: 'Roles', description: 'Custom role creation and granular permissions' },
];

export const ALL_MODULE_KEYS = PLAN_MODULES.map((m) => m.key);

export function getModuleShortName(key: string): string {
  return PLAN_MODULES.find((m) => m.key === key)?.short ?? key;
}