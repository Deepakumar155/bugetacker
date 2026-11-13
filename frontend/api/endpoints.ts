// Next.js route handlers (app/api/...)
export const LOCAL_ENDPOINTS = {
  login: '/auth/login',
  logout: '/auth/logout',
} as const;

// FastAPI endpoints (Swagger la irukkura path)
export const ENDPOINTS = {
  auth: {
    me: '/auth/me',
  },
} as const;