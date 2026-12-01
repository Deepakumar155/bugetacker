'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createDemoUser,
  deleteDemoUser,
  expireDemoUserNow,
  extendDemoUser,
  getDemoUsers,
  getDemoUserStats,
  getTenantRolesForDemo,
  resetDemoUserPassword,
  toggleDemoUserStatus,
  updateDemoUser,
} from '@/api/demo-users.api';
import { queryKeys } from '@/lib/query-keys';
import type { DemoUserListParams } from '../types/demo-users.types';
import type {
  CreateDemoUserValues,
  EditDemoUserValues,
  ExtendDemoUserValues,
  ResetDemoPasswordValues,
} from '../schemas/demo-user.schema';

export function useDemoUsers(params: DemoUserListParams) {
  return useQuery({
    queryKey: queryKeys.demoUsers.list(params),
    queryFn: () => getDemoUsers(params),
    placeholderData: keepPreviousData,
  });
}

export function useDemoUserStats() {
  return useQuery({
    queryKey: queryKeys.demoUsers.stats,
    queryFn: getDemoUserStats,
  });
}

export function useTenantRolesForDemo(tenantId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.demoUsers.tenantRoles(tenantId),
    queryFn: () => getTenantRolesForDemo(tenantId),
    enabled: enabled && Boolean(tenantId),
  });
}

function useInvalidateDemoUsers() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: queryKeys.demoUsers.all });
    qc.invalidateQueries({ queryKey: queryKeys.tenants.all });
  };
}

export function useCreateDemoUser() {
  const invalidate = useInvalidateDemoUsers();
  return useMutation({
    mutationFn: (values: CreateDemoUserValues) => createDemoUser(values),
    onSuccess: invalidate,
  });
}

export function useUpdateDemoUser() {
  const invalidate = useInvalidateDemoUsers();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: EditDemoUserValues }) => updateDemoUser(id, values),
    onSuccess: invalidate,
  });
}

export function useExtendDemoUser() {
  const invalidate = useInvalidateDemoUsers();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: ExtendDemoUserValues }) => extendDemoUser(id, values),
    onSuccess: invalidate,
  });
}

export function useExpireDemoUserNow() {
  const invalidate = useInvalidateDemoUsers();
  return useMutation({
    mutationFn: (id: string) => expireDemoUserNow(id),
    onSuccess: invalidate,
  });
}

export function useToggleDemoUserStatus() {
  const invalidate = useInvalidateDemoUsers();
  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => toggleDemoUserStatus(id, isActive),
    onSuccess: invalidate,
  });
}

export function useResetDemoUserPassword() {
  const invalidate = useInvalidateDemoUsers();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: ResetDemoPasswordValues }) => resetDemoUserPassword(id, values),
    onSuccess: invalidate,
  });
}

export function useDeleteDemoUser() {
  const invalidate = useInvalidateDemoUsers();
  return useMutation({
    mutationFn: (id: string) => deleteDemoUser(id),
    onSuccess: invalidate,
  });
}
