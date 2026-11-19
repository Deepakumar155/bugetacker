# Unified Login Setup

The application now uses one login page: `/login`.

## Temporary mock credentials

- Super Admin: `admin@inaivia.com` / `admin@123`
- Tenant Admin: `admin@marlensoft.com` / `Tenant@123`

Mock login is controlled by `NEXT_PUBLIC_MOCK_LOGIN=true` in `.env.local`.

## Backend contract

Set both `NEXT_PUBLIC_MOCK_LOGIN=false` and `NEXT_PUBLIC_MOCK_API=false` when the backend is ready.

The frontend sends one login request:

`POST /auth/login`

Request body:

```json
{
  "email": "admin@example.com",
  "password": "your-password"
}
```

The response must contain:

```json
{
  "access_token": "JWT_ACCESS_TOKEN",
  "is_platform_admin": true
}
```

- `is_platform_admin: true` routes to `/super-admin/dashboard`.
- `is_platform_admin: false` routes to `/admin-{tenantSlug}/dashboard`.

For tenant admins, after the login response, the frontend reads `GET /auth/me` using the returned access token to obtain `tenant_slug` (or `tenant_name` / `tenant_id` as a fallback) and `must_reset_password`. This is a profile lookup, not a second login endpoint.

Expected tenant `/auth/me` fields include `id`, `email`, `tenant_id`, `tenant_name`, `tenant_slug`, and optionally `must_reset_password`.

## Files changed

- Added `app/(auth)/login/page.tsx`
- Added `features/auth/components/UnifiedLoginForm.tsx`
- Added `features/auth/hooks/useUnifiedLogin.ts`
- Added `api/unified-auth.api.ts`
- Updated both legacy login URLs to redirect to `/login`
- Updated `app/page.tsx` and `lib/constants.ts`
- Removed old role-specific login forms/hooks/showcases and duplicate login API functions
- Existing dashboard layouts, dashboard UI, project/users modules, colors, and typography were not redesigned.
