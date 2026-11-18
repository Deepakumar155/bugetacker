export const ROUTES = {
  superAdmin: {
    login: '/super-admin/login',
    dashboard: '/super-admin/dashboard',
    tenants: '/super-admin/tenants',
    plans: '/super-admin/plans',
  },
  admin: {
    login: '/admin/login',
    dashboard: '/admin/dashboard',
    projects: '/admin/projects',
    teams: '/admin/teams',
  },
} as const;