
export const LOCAL_ENDPOINTS = {
  login: '/api/v1/auth/login',
  logout: '/api/v1/auth/logout',
  tenantLogin: '/api/v1/auth/tenant-login',
  tenantLogout: '/api/v1/auth/tenant-logout',
} as const;

export const ENDPOINTS = {
  auth: {
    login: '/api/v1/auth/login',
    me: '/api/v1/auth/me',
  },
  tenantAuth: {
    me: '/api/v1/tenant/auth/me',
  },
  tenants: {
    list: '/api/v1/platform-admin/tenants/',
    stats: '/api/v1/platform-admin/tenants/dashboard-stats',
    status: (id: string) =>
      `/api/v1/platform-admin/tenants/${id}/status`,
  },
  plans: {
    list: '/api/v1/superadmin/plans',
    status: (id: string) =>
      `/api/v1/superadmin/plans/${id}/status`,
  },
} as const;
