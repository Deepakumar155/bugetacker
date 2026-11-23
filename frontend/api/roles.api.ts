import { api } from '@/lib/api';
import { ENDPOINTS } from './endpoints';

export async function getPermissions() {
  return api.get(ENDPOINTS.roles.permissions);
}

export async function getRoles() {
  return api.get(ENDPOINTS.roles.list);
}

export async function getRole(id: string) {
  return api.get(ENDPOINTS.roles.detail(id));
}

export async function createRole(data: Record<string, unknown>) {
  return api.post(ENDPOINTS.roles.list, data);
}

export async function updateRole(id: string, data: Record<string, unknown>) {
  return api.put(ENDPOINTS.roles.detail(id), data);
}

export async function deleteRole(id: string) {
  return api.delete(ENDPOINTS.roles.detail(id));
}

export async function assignUserRole(userId: string, roleId: string) {
  return api.put(ENDPOINTS.roles.assignUserRole(userId), { role_id: roleId });
}
