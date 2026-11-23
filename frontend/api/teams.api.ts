import { api } from '@/lib/api';
import { ENDPOINTS } from './endpoints';

export async function getTeams(params?: { search?: string }) {
  const qs = params?.search ? `?search=${encodeURIComponent(params.search)}` : '';
  return api.get(`${ENDPOINTS.teams.list}${qs}`);
}

export async function getTeam(id: string) {
  return api.get(ENDPOINTS.teams.detail(id));
}

export async function createTeam(data: Record<string, unknown>) {
  return api.post(ENDPOINTS.teams.list, data);
}

export async function updateTeam(id: string, data: Record<string, unknown>) {
  return api.put(ENDPOINTS.teams.detail(id), data);
}

export async function deleteTeam(id: string) {
  return api.delete(ENDPOINTS.teams.detail(id));
}

export async function addTeamMember(teamId: string, userId: string, isLead: boolean) {
  return api.post(ENDPOINTS.teams.members(teamId), { user_id: userId, is_lead: isLead });
}

export async function removeTeamMember(teamId: string, userId: string) {
  return api.delete(ENDPOINTS.teams.member(teamId, userId));
}
