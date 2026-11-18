export const queryKeys = {
  auth: {
    me: ['auth', 'me'] as const,
  },
  tenantAuth: {
    me: ['tenant-auth', 'me'] as const,
  },
  tenants: {
    all: ['tenants'] as const,
    list: (params: object) => ['tenants', 'list', params] as const,
    stats: ['tenants', 'stats'] as const,
  },
  plans: {
    all: ['plans'] as const,
    list: ['plans', 'list'] as const,
  },
} as const;