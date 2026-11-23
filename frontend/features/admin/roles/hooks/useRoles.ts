'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getRoles,
  getPermissions,
  createRole,
  updateRole,
  deleteRole,
  assignUserRole,
} from '@/api/roles.api';
import type { Role, PermissionGroup } from '../types/roles.types';

export function useRoles() {
  return useQuery({
    queryKey: ['roles', 'list'],
    queryFn: async () => {
      const res = await getRoles();
      return (res as unknown as Role[]) ?? [];
    },
  });
}

export function usePermissions() {
  return useQuery({
    queryKey: ['roles', 'permissions'],
    queryFn: async () => {
      const res = await getPermissions();
      return (res as unknown as PermissionGroup[]) ?? [];
    },
  });
}

export function useCreateRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Record<string, unknown>) => createRole(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['roles', 'list'] });
    },
  });
}

export function useUpdateRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
      updateRole(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['roles', 'list'] });
    },
  });
}

export function useDeleteRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteRole(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['roles', 'list'] });
    },
  });
}

export function useAssignUserRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, roleId }: { userId: string; roleId: string }) =>
      assignUserRole(userId, roleId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['roles', 'list'] });
    },
  });
}
