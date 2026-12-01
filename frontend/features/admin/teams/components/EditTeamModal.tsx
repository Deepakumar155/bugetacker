'use client';

import { useState, useEffect, useMemo } from 'react';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import Autocomplete from '@mui/material/Autocomplete';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Avatar from '@mui/material/Avatar';
import IconButton from '@mui/material/IconButton';
import RemoveCircleOutlineIcon from '@mui/icons-material/RemoveCircleOutlined';
import StarOutlinedIcon from '@mui/icons-material/StarOutlined';
import StarBorderOutlinedIcon from '@mui/icons-material/StarBorderOutlined';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { useUpdateTeam, useTeam, useTeams } from '../hooks/useTeams';
import { useUsers } from '../../users/hooks/useUsers';
import type { Team } from '../types/teams.types';
import type { TenantUser } from '../../users/types/users.types';

interface Props {
  team: Team | null;
  open: boolean;
  onClose: () => void;
}

function getInitials(name: string) {
  return (name || '?')
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export default function EditTeamModal({ team, open, onClose }: Props) {
  const toast = useToast();
  const mutation = useUpdateTeam();
  const { data: fullTeam } = useTeam(open && team ? team.id : null);
  const {
    data: usersData,
    isLoading: loadingUsers,
    isError: usersError,
  } = useUsers(
    { page: 1, limit: 100, search: '', role: 'all', status: 'active' },
    { enabled: open },
  );
  const allUsers = usersData?.items ?? [];
  const { data: allTeams = [] } = useTeams(undefined, { enabled: open });
  const assignedElsewhereIds = useMemo(() => {
    const ids = new Set<string>();
    allTeams.forEach((t) => {
      if (t.id !== team?.id) {
        (t.members ?? []).forEach((m) => ids.add(m.user_id));
      }
    });
    return ids;
  }, [allTeams, team?.id]);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [leadId, setLeadId] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (fullTeam) {
      setName(fullTeam.name);
      setDescription(fullTeam.description ?? '');
      const members = fullTeam.members ?? [];
      setSelectedMemberIds(members.map((m) => m.user_id));
      const lead = members.find((m) => m.is_lead);
      setLeadId(lead?.user_id ?? null);
    }
  }, [fullTeam]);

  const handleClose = () => { setError(''); mutation.reset(); onClose(); };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!team || !name.trim()) { setError('Team name is required'); return; }
    setError('');
    mutation.mutate(
      { id: team.id, data: { name: name.trim(), description: description.trim() || undefined, member_ids: selectedMemberIds, lead_id: leadId ?? undefined } },
      {
        onSuccess: () => { toast.success(`Team "${name.trim()}" updated`); handleClose(); },
        onError: (err) => setError(getErrorMessage(err)),
      },
    );
  };

  const currentMemberUsers: TenantUser[] = selectedMemberIds
    .map((id) => {
      const fromUsers = allUsers.find((u) => u.id === id);
      if (fromUsers) return fromUsers;
      const fromTeam = fullTeam?.members?.find((m) => m.user_id === id);
      if (fromTeam) {
        return {
          id: fromTeam.user_id,
          firstName: '',
          lastName: '',
          name: fromTeam.name,
          email: fromTeam.email,
          role: 'member',
          isActive: true,
          createdAt: fromTeam.joined_at,
        };
      }
      return null;
    })
    .filter((u): u is TenantUser => Boolean(u));
  const availableUsers: TenantUser[] = allUsers.filter(
    (u) => !selectedMemberIds.includes(u.id) && !assignedElsewhereIds.has(u.id),
  );

  const removeMember = (userId: string) => {
    setSelectedMemberIds((prev) => prev.filter((id) => id !== userId));
    if (leadId === userId) setLeadId(null);
  };

  return (
    <Modal open={open} onClose={handleClose} title={`Edit Team: ${team?.name ?? ''}`} width={640}>
      <Box component="form" noValidate onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2.5, pt: 1 }}>
        {(error || mutation.isError) && <Alert severity="error">{error || getErrorMessage(mutation.error)}</Alert>}
        {usersError && <Alert severity="warning">Could not load users list. Existing members remain intact.</Alert>}

        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
          <TextField label="Team Name *" fullWidth size="small" value={name} onChange={(e) => setName(e.target.value)} />
          <TextField label="Description" fullWidth size="small" value={description} onChange={(e) => setDescription(e.target.value)} />
        </Box>

        <Divider />

        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>Members ({selectedMemberIds.length})</Typography>
          </Box>

          {/* Current members list */}
          {currentMemberUsers.length > 0 && (
            <Box sx={{ display: 'grid', gap: 0.75, mb: 2, maxHeight: 200, overflowY: 'auto' }}>
              {currentMemberUsers.map((u) => (
                <Box key={u.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1, borderRadius: 1, border: '1px solid', borderColor: 'divider' }}>
                  <Avatar sx={{ width: 30, height: 30, fontSize: 12, bgcolor: 'primary.light' }}>{getInitials(u.name)}</Avatar>
                  <Box sx={{ flex: 1 }}>
                    <Typography sx={{ fontSize: 13, fontWeight: 500 }}>{u.name}</Typography>
                    <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>{u.email}</Typography>
                  </Box>
                  {leadId === u.id && <Chip label="Lead" size="small" color="primary" sx={{ height: 20, fontSize: 10 }} />}
                  <IconButton size="small" color={leadId === u.id ? 'primary' : 'default'} title={leadId === u.id ? 'Remove as Lead' : 'Set as Lead'} onClick={() => setLeadId(leadId === u.id ? null : u.id)}>
                    {leadId === u.id ? <StarOutlinedIcon fontSize="small" /> : <StarBorderOutlinedIcon fontSize="small" />}
                  </IconButton>
                  <IconButton size="small" color="error" title="Remove from team" onClick={() => removeMember(u.id)}>
                    <RemoveCircleOutlineIcon fontSize="small" />
                  </IconButton>
                </Box>
              ))}
            </Box>
          )}

          {/* Add more members */}
          <Autocomplete<TenantUser, true>
            multiple
            disableCloseOnSelect
            size="small"
            loading={loadingUsers}
            options={availableUsers}
            isOptionEqualToValue={(opt, val) => opt.id === val.id}
            getOptionLabel={(u) => `${u.name} (${u.email})`}
            value={[]}
            onChange={(_, vals) => { if (vals.length > 0) setSelectedMemberIds((prev) => [...prev, ...vals.map((v) => v.id)]); }}
            renderInput={(params) => <TextField {...params} placeholder="Add more members..." />}
          />
        </Box>

        <ModalActions onCancel={handleClose} submitLabel="Save Changes" loading={mutation.isPending} />
      </Box>
    </Modal>
  );
}
