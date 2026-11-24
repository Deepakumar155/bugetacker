'use client';

import { useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Chip from '@mui/material/Chip';
import Avatar from '@mui/material/Avatar';
import AvatarGroup from '@mui/material/AvatarGroup';
import TextField from '@mui/material/TextField';
import InputAdornment from '@mui/material/InputAdornment';
import LinearProgress from '@mui/material/LinearProgress';
import Alert from '@mui/material/Alert';
import AddIcon from '@mui/icons-material/Add';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import SearchIcon from '@mui/icons-material/Search';
import Card from '@/components/ui/Card/Card';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import PageHeader from '@/components/layout/PageHeader/PageHeader';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import { useTeams, useDeleteTeam } from '../hooks/useTeams';
import CreateTeamModal from './CreateTeamModal';
import EditTeamModal from './EditTeamModal';
import type { Team } from '../types/teams.types';

function getInitials(name: string) {
  return name.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 2);
}

export default function TeamsView() {
  const toast = useToast();
  const { canAny } = useTenantPermissions();
  const canCreateTeam = canAny(PERMISSIONS.teamsCreate);
  const canUpdateTeam = canAny(PERMISSIONS.teamsUpdate);
  const canDeleteTeam = canAny(PERMISSIONS.teamsDelete);

  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const { data: teams = [], isLoading, isError, refetch } = useTeams(search || undefined);
  const deleteMutation = useDeleteTeam();

  const handleDelete = (team: Team) => {
    if (team.members_count > 0) {
      toast.error(`Cannot delete "${team.name}": remove ${team.members_count} member(s) first.`);
      return;
    }
    if (confirm(`Delete team "${team.name}"? This cannot be undone.`)) {
      deleteMutation.mutate(team.id, {
        onSuccess: () => toast.success(`Team "${team.name}" deleted`),
        onError: (err) => toast.error(getErrorMessage(err)),
      });
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title="Teams"
        subtitle="Organise users into cross-functional teams for projects and test runs"
        action={
          canCreateTeam ? (
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreateOpen(true)} sx={{ py: 1, px: 2.5, fontSize: 14 }}>
              Create Team
            </Button>
          ) : undefined
        }
      />

      <Box sx={{ display: 'grid', gap: 3 }}>
        {isError && (
          <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => refetch()}>Retry</Button>}>
            Could not load teams.
          </Alert>
        )}

        {/* Search */}
        <Box sx={{ maxWidth: 360 }}>
          <TextField
            size="small"
            fullWidth
            placeholder="Search teams..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" sx={{ color: 'text.disabled' }} />
                  </InputAdornment>
                ),
              },
            }}
          />
        </Box>

        {/* Loading */}
        {isLoading && <LinearProgress sx={{ height: 2, borderRadius: 1 }} />}

        {/* Teams grid */}
        {!isLoading && teams.length === 0 && (
          <Box sx={{ textAlign: 'center', py: 8 }}>
            <GroupsOutlinedIcon sx={{ fontSize: 48, color: 'text.disabled', mb: 1 }} />
            <Typography variant="h6" color="text.secondary">No teams yet</Typography>
            <Typography variant="body2" color="text.disabled">Create your first team to get started</Typography>
          </Box>
        )}

        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: '1fr 1fr 1fr' } }}>
          {teams.map((team) => (
            <Card key={team.id} sx={{ p: 2.5, display: 'flex', flexDirection: 'column', gap: 2 }}>
              {/* Header */}
              <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                  <Avatar sx={{ bgcolor: 'primary.main', width: 36, height: 36, fontSize: 14, fontWeight: 700 }}>
                    {getInitials(team.name)}
                  </Avatar>
                  <Box>
                    <Typography sx={{ fontWeight: 600, fontSize: 14, lineHeight: 1.3 }}>{team.name}</Typography>
                    <Chip
                      label={team.is_active ? 'Active' : 'Inactive'}
                      size="small"
                      color={team.is_active ? 'success' : 'default'}
                      variant="outlined"
                      sx={{ height: 18, fontSize: 10, mt: 0.25 }}
                    />
                  </Box>
                </Box>
                {(canUpdateTeam || canDeleteTeam) && (
                  <Box sx={{ display: 'flex', gap: 0.25 }}>
                    {canUpdateTeam && (
                      <IconButton size="small" onClick={() => setEditingTeam(team)} title="Edit Team">
                        <EditOutlinedIcon fontSize="small" />
                      </IconButton>
                    )}
                    {canDeleteTeam && (
                      <IconButton size="small" color="error" onClick={() => handleDelete(team)} title="Delete Team">
                        <DeleteOutlinedIcon fontSize="small" />
                      </IconButton>
                    )}
                  </Box>
                )}
              </Box>

              {/* Description */}
              {team.description && (
                <Typography sx={{ fontSize: 12.5, color: 'text.secondary', lineHeight: 1.5 }}>
                  {team.description}
                </Typography>
              )}

              {/* Members */}
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mt: 'auto' }}>
                <Chip
                  label={`${team.members_count} member${team.members_count === 1 ? '' : 's'}`}
                  size="small"
                  variant="outlined"
                  sx={{ fontSize: 11, height: 22 }}
                />
              </Box>
            </Card>
          ))}
        </Box>
      </Box>

      {canCreateTeam && <CreateTeamModal open={createOpen} onClose={() => setCreateOpen(false)} />}
      {canUpdateTeam && <EditTeamModal team={editingTeam} open={Boolean(editingTeam)} onClose={() => setEditingTeam(null)} />}
    </PageContainer>
  );
}
