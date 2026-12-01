export const ROUTES = {
  superAdmin: {
    login: '/login',
    dashboard: '/super-admin/dashboard',
    tenants: '/super-admin/tenants',
    demoUsers: '/super-admin/demo-users',
    plans: '/super-admin/plans',
    auditLogs: '/super-admin/audit-logs',
  },
  admin: {
    login: '/login',
    projects: '/admin/projects',
    users: '/admin/users',          
    
  },
} as const;