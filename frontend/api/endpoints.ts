export const ENDPOINTS = {
  auth: {
    login: '/auth/login',     
    me: '/auth/me',           
  },
  tenantAuth: {
    me: '/auth/me',
    changePassword: '/auth/change-password',
  },
  tenants: {
    list: '/tenants',         
    stats: '/tenants/stats',
    status: (id: string) => `/tenants/${id}/status`,
    detail: (id: string) => `/superadmin/tenants/${id}`,                         
    resetPassword: (id: string) => `/superadmin/tenants/${id}/reset-admin-password`,
  },
    projects: {
    list: '/projects',
  },
  users: {
    list: '/users',
    status: (id: string) => `/users/${id}/status`,
    usage: '/tenant/usage',
  },
  plans: {
    list: '/plans',
    status: (id: string) => `/plans/${id}/status`,
  },
} as const;