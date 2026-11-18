
export const LOCAL_ENDPOINTS = {
  login: '/auth/login',
  logout: '/auth/logout',
  tenantLogin: '/auth/tenant-login',
  tenantLogout: '/auth/tenant-logout',
} as const;

export const ENDPOINTS = {
  auth: {
    login: '/superadmin/auth/login',
    me: '/superadmin/auth/me',
  },
  tenantAuth: {
    me: '/tenant/auth/me',
  },
  tenants: {
    list: '/platform-admin/tenants/',
    stats: '/platform-admin/tenants/dashboard-stats',
    status: (id: string) => `/platform-admin/tenants/${id}/status`,
  },
  plans: {
    list: '/superadmin/plans',
    status: (id: string) => `/superadmin/plans/${id}/status`,
  },
} as const;
