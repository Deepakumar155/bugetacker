import type { TenantAdminUser } from '@/features/admin/auth/types/auth.types';

export const ADMIN_ROLE_NAMES = new Set(['admin', 'tenant_admin', 'tenant admin']);

export function isAdminUser(
  user?: Pick<TenantAdminUser, 'role' | 'permissions'> | null,
): boolean {
  if (!user) return false;
  const roleName = (user.role ?? '').trim().toLowerCase();
  if (ADMIN_ROLE_NAMES.has(roleName)) return true;
  const perms = user.permissions ?? {};
  return perms.admin === true || perms['*'] === true;
}

export function hasPermission(
  user: Pick<TenantAdminUser, 'role' | 'permissions'> | null | undefined,
  requiredPermission: string,
): boolean {
  if (!user) return false;
  if (isAdminUser(user)) return true;

  const perms = user.permissions ?? {};
  if (perms[requiredPermission] === true) return true;

  if (requiredPermission.includes(':')) {
    const [domain] = requiredPermission.split(':', 1);
    if (perms[`${domain}:*`] === true) return true;
  }

  return false;
}

export function hasAnyPermission(
  user: Pick<TenantAdminUser, 'role' | 'permissions'> | null | undefined,
  requiredPermissions?: readonly string[],
): boolean {
  if (!requiredPermissions || requiredPermissions.length === 0) return true;
  if (!user) return false;
  return requiredPermissions.some((perm) => hasPermission(user, perm));
}

export function userHasJobPermission(
  user: { role?: string | null; permissions?: Record<string, boolean> | null } | null | undefined,
  requiredPermissions: readonly string[],
): boolean {
  if (!user) return false;
  if (!user.permissions) return true;
  return hasAnyPermission({ role: user.role ?? '', permissions: user.permissions }, requiredPermissions);
}

export const PERMISSIONS = {
  projectsView: ['admin', 'project:read', 'project:create', 'project:update', 'project:delete', 'project:manage'],
  projectsCreate: ['admin', 'project:create'],
  projectsUpdate: ['admin', 'project:update', 'project:manage'],
  projectsDelete: ['admin', 'project:delete'],
  projectsManage: ['admin', 'project:manage', 'project:update'],

  issuesView: ['admin', 'issue:read', 'issue:create', 'issue:update', 'issue:transition', 'issue:comment', 'issue:delete', 'issue:manage'],
  issuesCreate: ['admin', 'issue:create', 'issue:manage'],
  issuesUpdate: ['admin', 'issue:update', 'issue:manage'],
  issuesTransition: ['admin', 'issue:transition', 'issue:manage'],
  issuesComment: ['admin', 'issue:comment', 'comment:create', 'issue:manage'],
  issuesDelete: ['admin', 'issue:delete', 'issue:manage'],

  testCasesView: ['admin', 'test_case:read', 'test_case:create', 'test_case:update', 'test_case:delete', 'test_case:manage'],
  testCasesCreate: ['admin', 'test_case:create', 'test_case:manage'],
  testCasesUpdate: ['admin', 'test_case:update', 'test_case:manage'],
  testCasesDelete: ['admin', 'test_case:delete', 'test_case:manage'],

  testRunsView: ['admin', 'test_runs:read', 'test_runs:create', 'test_runs:update', 'test_runs:execute', 'test_runs:delete', 'test:read', 'test:write'],
  testRunsCreate: ['admin', 'test_runs:create', 'test:write'],
  testRunsUpdate: ['admin', 'test_runs:update', 'test:write'],
  testRunsExecute: ['admin', 'test_runs:execute', 'test:write'],
  testRunsDelete: ['admin', 'test_runs:delete', 'test:write'],

  teamsView: ['admin', 'team:read', 'team:create', 'team:update', 'team:delete', 'team:manage'],
  teamsCreate: ['admin', 'team:create', 'team:manage'],
  teamsUpdate: ['admin', 'team:update', 'team:manage'],
  teamsDelete: ['admin', 'team:delete', 'team:manage'],
  teamsManage: ['admin', 'team:manage'],

  timesheetsView: ['admin', 'timesheet:read', 'timesheet:write', 'timesheet:approve', 'timesheet:manage'],
  timesheetsWrite: ['admin', 'timesheet:write', 'timesheet:manage'],
  timesheetsApprove: ['admin', 'timesheet:approve', 'timesheet:manage'],
  timesheetsManage: ['admin', 'timesheet:manage'],

  usersView: ['admin', 'user:read', 'user:create', 'user:manage'],
  usersCreate: ['admin', 'user:create', 'user:manage'],
  usersManage: ['admin', 'user:manage'],

  rolesView: ['admin', 'role:read', 'role:manage'],
  rolesManage: ['admin', 'role:manage'],

  approvalsView: ['admin', 'approval:read', 'approval:manage'],
  approvalsManage: ['admin', 'approval:manage'],

  masterDataView: ['admin', 'master_data:read', 'master_data:manage'],
  masterDataManage: ['admin', 'master_data:manage'],
  workflowsView: ['admin', 'workflow:read', 'workflow:manage'],
  workflowsManage: ['admin', 'workflow:manage'],
  notificationRulesView: ['admin', 'notification_rules:read', 'notification_rules:manage'],
  notificationRulesManage: ['admin', 'notification_rules:manage'],

  settingsView: [
    'admin',
    'master_data:read',
    'master_data:manage',
    'workflow:read',
    'workflow:manage',
    'notification_rules:read',
    'notification_rules:manage',
  ],

  analyticsView: ['admin', 'analytics:read'],
  auditLogsView: ['admin', 'audit_log:read'],
} as const;
