export const ROUTES = {
  superAdmin: {
    login: '/login',
    dashboard: '/super-admin/dashboard',
    tenants: '/super-admin/tenants',
    plans: '/super-admin/plans',
  },
  admin: {
    login: '/login',
    projects: '/admin/projects',
    users: '/admin/users',          
    
  },
} as const;