'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  List,
  ListItemButton,
  ListItemText,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { assignProjectTeam, removeProjectTeam } from '@/api/projects.api';
import { useToast } from '@/components/feedback/Toast/Toast';
import Modal from '@/components/ui/Modal/Modal';
import { useTeams } from '@/features/admin/teams/hooks/useTeams';
import type { Team } from '@/features/admin/teams/types/teams.types';
import type { TenantUser } from '@/features/admin/users/types/users.types';
import { getErrorMessage } from '@/lib/api-error';
import { queryKeys } from '@/lib/query-keys';
import { formatRole, getInitials } from '@/lib/utils';
import { useUpdateProject } from '../../hooks/useUpdateProject';
import type { Project, ProjectTeamItem } from '../../types/projects.types';

const EMPTY_TEAMS: Team[] = [];

interface AssignTeamGroupModalProps {
  open: boolean;
  onClose: () => void;
  project: Project;
}

export function AssignTeamGroupModal({ open, onClose, project }: AssignTeamGroupModalProps) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data: teamsData, isLoading } = useTeams(undefined, { enabled: open });
  const teams = teamsData ?? EMPTY_TEAMS;

  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setSearch('');
    setError('');
  }, [open]);

  const assignedIds = useMemo(
    () => new Set((project.teams ?? []).map((t) => t.team_id)),
    [project.teams],
  );

  const availableTeams = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teams.filter((team) => {
      if (assignedIds.has(team.id)) return false;
      if (!q) return true;
      return (
        team.name.toLowerCase().includes(q) ||
        (team.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [teams, assignedIds, search]);

  const assignMutation = useMutation({
    mutationFn: (teamId: string) => assignProjectTeam(project.id, teamId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', 'detail', project.id] });
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.all });
      toast.success('Team assigned to project');
    },
    onError: (err) => setError(getErrorMessage(err)),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Assign Entire Team"
      subtitle="Add a workspace team group to this project"
      width={560}
    >
      <Stack spacing={2}>
        {error && <Alert severity="error" sx={{ borderRadius: '10px' }}>{error}</Alert>}

        <TextField
          size="small"
          fullWidth
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search team groups..."
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                </InputAdornment>
              ),
            },
          }}
        />

        {isLoading ? (
          <Typography sx={{ py: 3, textAlign: 'center', fontSize: 13.5, color: 'text.secondary' }}>
            Loading teams...
          </Typography>
        ) : availableTeams.length === 0 ? (
          <Typography sx={{ py: 3, textAlign: 'center', fontSize: 13.5, color: 'text.secondary' }}>
            {teams.length === 0
              ? 'No teams exist in this workspace yet.'
              : 'All matching teams are already assigned to this project.'}
          </Typography>
        ) : (
          <Stack spacing={1} sx={{ maxHeight: 340, overflowY: 'auto', pr: 0.5 }}>
            {availableTeams.map((team) => (
              <Box
                key={team.id}
                sx={{
                  p: 1.5,
                  borderRadius: '10px',
                  border: '1px solid',
                  borderColor: 'divider',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 2,
                }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontSize: 14, fontWeight: 600 }} noWrap>
                    {team.name}
                  </Typography>
                  <Typography sx={{ fontSize: 12, color: 'text.secondary' }} noWrap>
                    {team.members_count} member{team.members_count === 1 ? '' : 's'}
                    {team.description ? ` · ${team.description}` : ''}
                  </Typography>
                </Box>
                <Button
                  size="small"
                  variant="contained"
                  disabled={assignMutation.isPending}
                  onClick={() => assignMutation.mutate(team.id)}
                  sx={{
                    textTransform: 'none',
                    borderRadius: '8px',
                    bgcolor: '#5B45F5',
                    '&:hover': { bgcolor: '#4B36E0' },
                    flexShrink: 0,
                  }}
                >
                  Assign
                </Button>
              </Box>
            ))}
          </Stack>
        )}

        <Box sx={{ display: 'flex', justifyContent: 'flex-end', pt: 0.5 }}>
          <Button variant="outlined" onClick={onClose}>
            Done
          </Button>
        </Box>
      </Stack>
    </Modal>
  );
}

interface AddMembersModalProps {
  open: boolean;
  onClose: () => void;
  project: Project;
  allUsers: TenantUser[];
}

export function AddMembersModal({ open, onClose, project, allUsers }: AddMembersModalProps) {
  const toast = useToast();
  const updateProject = useUpdateProject();

  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setSearch('');
    setSelectedIds([]);
    setError('');
  }, [open]);

  const existingIds = useMemo(
    () => new Set(project.team_member_ids ?? []),
    [project.team_member_ids],
  );

  const candidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allUsers.filter((u) => {
      if (existingIds.has(u.id)) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
      );
    });
  }, [allUsers, existingIds, search]);

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleAssign = async () => {
    if (selectedIds.length === 0) return;
    setError('');
    try {
      const merged = Array.from(new Set([...(project.team_member_ids ?? []), ...selectedIds]));
      await updateProject.mutateAsync({
        projectId: project.id,
        data: { team_member_ids: merged },
      });
      toast.success(`Added ${selectedIds.length} member${selectedIds.length === 1 ? '' : 's'}`);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add Team Members"
      subtitle="Select workspace users to add to this project"
      width={560}
    >
      <Stack spacing={2}>
        {error && <Alert severity="error" sx={{ borderRadius: '10px' }}>{error}</Alert>}

        <TextField
          size="small"
          fullWidth
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, email, or role..."
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                </InputAdornment>
              ),
            },
          }}
        />

        {candidates.length === 0 ? (
          <Typography sx={{ py: 3, textAlign: 'center', fontSize: 13.5, color: 'text.secondary' }}>
            No unassigned workspace users match your search.
          </Typography>
        ) : (
          <List
            dense
            sx={{
              maxHeight: 320,
              overflowY: 'auto',
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: '10px',
              py: 0,
            }}
          >
            {candidates.map((user) => {
              const checked = selectedIds.includes(user.id);
              return (
                <ListItemButton
                  key={user.id}
                  onClick={() => toggleId(user.id)}
                  divider
                  sx={{ gap: 1.5 }}
                >
                  <Checkbox edge="start" checked={checked} tabIndex={-1} disableRipple size="small" />
                  <Avatar sx={{ width: 28, height: 28, fontSize: 11, bgcolor: '#5B45F5' }}>
                    {getInitials(user.name || user.email)}
                  </Avatar>
                  <ListItemText
                    primary={user.name}
                    secondary={user.email}
                    slotProps={{
                      primary: { sx: { fontSize: 13.5, fontWeight: 600 } },
                      secondary: { sx: { fontSize: 12 } },
                    }}
                  />
                  <Chip size="small" label={formatRole(user.role)} sx={{ fontSize: 11 }} />
                </ListItemButton>
              );
            })}
          </List>
        )}

        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.25 }}>
          <Button variant="outlined" onClick={onClose} disabled={updateProject.isPending}>
            Cancel
          </Button>
          <Button
            variant="contained"
            disabled={selectedIds.length === 0 || updateProject.isPending}
            onClick={handleAssign}
            sx={{ bgcolor: '#5B45F5', '&:hover': { bgcolor: '#4B36E0' } }}
          >
            {updateProject.isPending
              ? 'Adding...'
              : `Add Selected (${selectedIds.length})`}
          </Button>
        </Box>
      </Stack>
    </Modal>
  );
}

interface RemoveMemberDialogProps {
  member: TenantUser | null;
  onClose: () => void;
  project: Project;
}

export function RemoveMemberDialog({ member, onClose, project }: RemoveMemberDialogProps) {
  const toast = useToast();
  const updateProject = useUpdateProject();

  const handleConfirm = async () => {
    if (!member) return;
    try {
      const nextIds = (project.team_member_ids ?? []).filter((id) => id !== member.id);
      await updateProject.mutateAsync({
        projectId: project.id,
        data: { team_member_ids: nextIds },
      });
      toast.success('Member removed from project');
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <Dialog open={Boolean(member)} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>Remove Member</DialogTitle>
      <DialogContent>
        <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
          Remove <strong>{member?.name || member?.email}</strong> from project team?
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button variant="outlined" onClick={onClose} disabled={updateProject.isPending}>
          Cancel
        </Button>
        <Button
          variant="contained"
          color="error"
          disabled={updateProject.isPending || !member}
          onClick={handleConfirm}
        >
          {updateProject.isPending ? 'Removing...' : 'Remove'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

interface RemoveTeamGroupDialogProps {
  teamItem: ProjectTeamItem | null;
  onClose: () => void;
  projectId: string;
}

export function RemoveTeamGroupDialog({
  teamItem,
  onClose,
  projectId,
}: RemoveTeamGroupDialogProps) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const mutation = useMutation({
    mutationFn: (teamId: string) => removeProjectTeam(projectId, teamId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', 'detail', projectId] });
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.all });
      toast.success('Team removed from project');
      onClose();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  return (
    <Dialog open={Boolean(teamItem)} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>Remove Team Group</DialogTitle>
      <DialogContent>
        <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
          Unassign team <strong>{teamItem?.team_name}</strong> from this project?
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button variant="outlined" onClick={onClose} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button
          variant="contained"
          color="error"
          disabled={mutation.isPending || !teamItem}
          onClick={() => teamItem && mutation.mutate(teamItem.team_id)}
        >
          {mutation.isPending ? 'Removing...' : 'Remove Team'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
