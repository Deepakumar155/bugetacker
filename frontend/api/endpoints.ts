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
    detail: (id: string) => `/projects/${id}`,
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
  issues: {
    list: '/issues',
    detail: (id: string) => `/issues/${id}`,
    transition: (id: string) => `/issues/${id}/transition`,
    comments: (id: string) => `/issues/${id}/comments`,
    comment: (id: string, cid: string) => `/issues/${id}/comments/${cid}`,
    history: (id: string) => `/issues/${id}/history`,
  },
  testSuites: {
    list: '/test-suites',
    detail: (id: string) => `/test-suites/${id}`,
  },
  testCases: {
    list: '/test-cases',
    detail: (id: string) => `/test-cases/${id}`,
    steps: (id: string) => `/test-cases/${id}/steps`,
    step: (id: string, stepId: string) => `/test-cases/${id}/steps/${stepId}`,
  },
  testRuns: {
    list: '/test-runs',
    detail: (id: string) => `/test-runs/${id}`,
    transition: (id: string) => `/test-runs/${id}/transitions`,
    summary: (id: string) => `/test-runs/${id}/summary`,
    results: (id: string) => `/test-runs/${id}/results`,
    resultDetail: (runId: string, resultId: string) => `/test-runs/${runId}/results/${resultId}`,
  },
  executionResults: {
    list: '/execution-results',
    detail: (id: string) => `/execution-results/${id}`,
  },
  masterData: {
    options: '/master-data/options',
    option: (id: string) => `/master-data/options/${id}`,
    fieldDefs: '/master-data/field-definitions',
    fieldDef: (id: string) => `/master-data/field-definitions/${id}`,
  },
  workflows: {
    list: '/workflows',
    detail: (id: string) => `/workflows/${id}`,
    states: (id: string) => `/workflows/${id}/states`,
    transitions: (id: string) => `/workflows/${id}/transitions`,
    validTransitions: (id: string) => `/workflows/${id}/transitions/valid`,
  },
  notificationRules: {
    list: '/notification-rules',
    detail: (id: string) => `/notification-rules/${id}`,
  },
  attachments: {
    list: '/attachments',
    detail: (id: string) => `/attachments/${id}`,
    download: (id: string) => `/attachments/${id}/download-url`,
  },
  roles: {
    list: '/roles',
    detail: (id: string) => `/roles/${id}`,
    permissions: '/roles/permissions',
    assignUserRole: (userId: string) => `/roles/users/${userId}/role`,
  },
  teams: {
    list: '/teams',
    detail: (id: string) => `/teams/${id}`,
    members: (teamId: string) => `/teams/${teamId}/members`,
    member: (teamId: string, userId: string) => `/teams/${teamId}/members/${userId}`,
  },
  approvalConfigs: {
    list: '/approval-configs',
    detail: (id: string) => `/approval-configs/${id}`,
  },
  timeLogs: {
    list: '/time-logs',
    summary: '/time-logs/summary',
    detail: (id: string) => `/time-logs/${id}`,
    issueLogs: (issueId: string) => `/issues/${issueId}/time-logs`,
  },
  timesheets: {
    list: '/timesheets',
    generate: '/timesheets/generate',
    pendingApprovals: '/timesheets/pending-approvals',
    detail: (id: string) => `/timesheets/${id}`,
    submit: (id: string) => `/timesheets/${id}/submit`,
    approve: (id: string) => `/timesheets/${id}/approve`,
    reject: (id: string) => `/timesheets/${id}/reject`,
  },
  analytics: {
    overview: '/analytics/overview',
  },
  userDetail: (id: string) => `/users/${id}`,
  userResetPassword: (id: string) => `/users/${id}/reset-password`,
} as const;
