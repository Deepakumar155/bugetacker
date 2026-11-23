export interface PermissionItem {
  key: string;
  label: string;
  description: string;
}

export interface PermissionGroup {
  category: string;
  description: string;
  permissions: PermissionItem[];
}

export interface Role {
  id: string;
  tenant_id?: string | null;
  role_name: string;
  description?: string | null;
  permissions: Record<string, boolean>;
  is_active: boolean;
  is_system: boolean;
  users_count: number;
  created_at: string;
  updated_at: string;
}

export interface RoleCreateValues {
  role_name: string;
  description?: string;
  permissions: Record<string, boolean>;
  is_active?: boolean;
}

export interface RoleUpdateValues {
  role_name?: string;
  description?: string;
  permissions?: Record<string, boolean>;
  is_active?: boolean;
}
