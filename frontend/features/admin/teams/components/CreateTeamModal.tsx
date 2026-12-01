'use client';

import { useState, useMemo } from 'react';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import Autocomplete from '@mui/material/Autocomplete';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { useCreateTeam, useTeams } from '../hooks/useTeams';
import { useUsers } from '../../users/hooks/useUsers';
import type { TenantUser } from '../../users/types/users.types';

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function CreateTeamModal({ open, onClose }: Props) {
  const toast = useToast();
  const mutation = useCreateTeam();
  const {
    data: usersData,
    isLoading: loadingUsers,
    isError: usersError,
  } = useUsers(
    { page: 1, limit: 100, search: '', role: 'all', status: 'active' },
    { enabled: open },
  );
  const allUsers = usersData?.items ?? [];
  const { data: existingTeams = [] } = useTeams(undefined, { enabled: open });
  const assignedElsewhereIds = useMemo(() => {
    const ids = new Set<string>();
    existingTeams.forEach((t) => {
      (t.members ?? []).forEach((m) => ids.add(m.user_id));
    });
    return ids;
  }, [existingTeams]);
  const availableUsers = useMemo(
    () => allUsers.filter((u) => !assignedElsewhereIds.has(u.id)),
    [allUsers, assignedElsewhereIds],
  );

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<TenantUser[]>([]);
  const [leadId, setLeadId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const handleClose = () => {
    setName(''); setDescription(''); setSelectedMembers([]); setLeadId(null); setError('');
    mutation.reset(); onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError('Team name is required'); return; }
    setError('');
    mutation.mutate(
      { name: name.trim(), description: description.trim() || undefined, member_ids: selectedMembers.map((u) => u.id), lead_id: leadId ?? undefined, is_active: true },
      {
        onSuccess: () => { toast.success(`Team "${name.trim()}" created`); handleClose(); },
        onError: (err) => setError(getErrorMessage(err)),
      },
    );
  };

  return (
    <Modal open={open} onClose={handleClose} title="Create Team" width={600}>
      <Box component="form" noValidate onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2.5, pt: 1 }}>
        {(error || mutation.isError) && <Alert severity="error">{error || getErrorMessage(mutation.error)}</Alert>}
        {usersError && <Alert severity="warning">Could not load users list. Please refresh and try again.</Alert>}

        <TextField label="Team Name *" fullWidth size="small" placeholder="e.g. Backend QA Squad" value={name} onChange={(e) => setName(e.target.value)} />
        <TextField label="Description" fullWidth size="small" multiline rows={2} placeholder="What does this team work on?" value={description} onChange={(e) => setDescription(e.target.value)} />

        <Box>
          <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1 }}>Members</Typography>
          <Autocomplete<TenantUser, true>
            multiple
            disableCloseOnSelect
            size="small"
            loading={loadingUsers}
            options={availableUsers}
            isOptionEqualToValue={(opt, val) => opt.id === val.id}
            getOptionLabel={(u) => `${u.name} (${u.email})`}
            value={selectedMembers}
            onChange={(_, vals) => { setSelectedMembers(vals); if (leadId && !vals.find((v) => v.id === leadId)) setLeadId(null); }}
            renderInput={(params) => <TextField {...params} placeholder="Search and select users..." />}
          />
        </Box>

        {selectedMembers.length > 0 && (
          <Box>
            <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 0.5 }}>Team Lead</Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 1 }}>Select one member as the team lead</Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              {selectedMembers.map((u) => (
                <FormControlLabel
                  key={u.id}
                  control={<Checkbox size="small" checked={leadId === u.id} onChange={() => setLeadId(leadId === u.id ? null : u.id)} />}
                  label={<Typography sx={{ fontSize: 13 }}>{u.name}</Typography>}
                  sx={{ m: 0, border: '1px solid', borderColor: leadId === u.id ? 'primary.main' : 'divider', borderRadius: 1, px: 1, py: 0.25 }}
                />
              ))}
            </Box>
          </Box>
        )}

        <ModalActions onCancel={handleClose} submitLabel="Create Team" loading={mutation.isPending} />
      </Box>
    </Modal>
  );
}
