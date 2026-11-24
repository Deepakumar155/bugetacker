'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getTeams, getTeam, createTeam, updateTeam, deleteTeam, addTeamMember, removeTeamMember } from '@/api/teams.api';
import type { Team } from '../types/teams.types';

export function useTeams(search?: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['teams', 'list', search],
    queryFn: async () => {
      const res = await getTeams({ search });
      return (res as unknown as Team[]) ?? [];
    },
    enabled: options?.enabled ?? true,
  });
}

export function useTeam(id: string | null) {
  return useQuery({
    queryKey: ['teams', 'detail', id],
    queryFn: async () => {
      const res = await getTeam(id!);
      return res as unknown as Team;
    },
    enabled: Boolean(id),
  });
}

export function useCreateTeam() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Record<string, unknown>) => createTeam(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['teams', 'list'] }),
  });
}

export function useUpdateTeam() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) => updateTeam(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['teams'] }),
  });
}

export function useDeleteTeam() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteTeam(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['teams', 'list'] }),
  });
}

export function useAddTeamMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ teamId, userId, isLead }: { teamId: string; userId: string; isLead: boolean }) =>
      addTeamMember(teamId, userId, isLead),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['teams'] }),
  });
}

export function useRemoveTeamMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ teamId, userId }: { teamId: string; userId: string }) => removeTeamMember(teamId, userId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['teams'] }),
  });
}
