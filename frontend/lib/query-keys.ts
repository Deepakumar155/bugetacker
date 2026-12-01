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
  demoUsers: {
    all: ['demo-users'] as const,
    list: (params: object) => ['demo-users', 'list', params] as const,
    stats: ['demo-users', 'stats'] as const,
    tenantRoles: (tenantId: string) => ['demo-users', 'tenant-roles', tenantId] as const,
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
  subscriptions: {
  all: ['subscriptions'] as const,
  tenant: (tenantId: string) =>
    ['subscriptions', 'tenant', tenantId] as const,
},
  issues: {
    all: ['issues'] as const,
    list: (params: object) => ['issues', 'list', params] as const,
    detail: (id: string) => ['issues', 'detail', id] as const,
    comments: (id: string) => ['issues', id, 'comments'] as const,
    history: (id: string) => ['issues', id, 'history'] as const,
  },
  testSuites: {
    all: ['test-suites'] as const,
    list: (params: object) => ['test-suites', 'list', params] as const,
    detail: (id: string) => ['test-suites', 'detail', id] as const,
  },
  testCases: {
    all: ['test-cases'] as const,
    list: (params: object) => ['test-cases', 'list', params] as const,
    detail: (id: string) => ['test-cases', 'detail', id] as const,
    steps: (id: string) => ['test-cases', id, 'steps'] as const,
  },
  testRuns: {
    all: ['test-runs'] as const,
    list: (params: object) => ['test-runs', 'list', params] as const,
    detail: (id: string) => ['test-runs', 'detail', id] as const,
    summary: (id: string) => ['test-runs', id, 'summary'] as const,
  },
  executionResults: {
    all: ['execution-results'] as const,
    list: (runId: string) => ['execution-results', 'list', runId] as const,
    detail: (id: string) => ['execution-results', 'detail', id] as const,
  },
  masterData: {
    all: ['master-data'] as const,
    options: (params: object) => ['master-data', 'options', params] as const,
    fieldDefs: (params: object) => ['master-data', 'field-definitions', params] as const,
  },
  workflows: {
    all: ['workflows'] as const,
    list: (params: object) => ['workflows', 'list', params] as const,
    detail: (id: string) => ['workflows', 'detail', id] as const,
    states: (id: string) => ['workflows', id, 'states'] as const,
    transitions: (id: string) => ['workflows', id, 'transitions'] as const,
  },
  notificationRules: {
    all: ['notification-rules'] as const,
    list: (params: object) => ['notification-rules', 'list', params] as const,
    detail: (id: string) => ['notification-rules', 'detail', id] as const,
  },
  attachments: {
    all: ['attachments'] as const,
    list: (params: object) => ['attachments', 'list', params] as const,
    detail: (id: string) => ['attachments', 'detail', id] as const,
  },
} as const;