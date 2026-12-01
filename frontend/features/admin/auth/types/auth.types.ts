export interface TenantAdminUser {
  id: string;
  name: string;
  email: string;
  role: string;
  permissions?: Record<string, boolean>;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  mustResetPassword?: boolean;
  isDemo?: boolean;
  demoExpiresAt?: string | null;
}
