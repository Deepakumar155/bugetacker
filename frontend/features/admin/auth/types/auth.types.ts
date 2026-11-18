export interface TenantAdminUser {
  id: string;
  name: string;
  email: string;
  role: string;
  tenantId: string;
  tenantName: string;
}

export interface TenantLoginResponse {
  success: boolean;
}