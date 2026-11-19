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
    projects: {
    all: ['projects'] as const,
    list: (params: object) => ['projects', 'list', params] as const,
  },
  users: {
    all: ['users'] as const,
    list: (params: object) => ['users', 'list', params] as const,
    usage: ['users', 'usage'] as const,
  },
  plans: {
    all: ['plans'] as const,
    list: ['plans', 'list'] as const,
    options: ['plans', 'options'] as const,
  },
} as const;