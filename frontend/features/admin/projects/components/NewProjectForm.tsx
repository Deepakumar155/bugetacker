'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import FormControl from '@mui/material/FormControl';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import MenuItem from '@mui/material/MenuItem';
import OutlinedInput from '@mui/material/OutlinedInput';
import Select from '@mui/material/Select';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import SearchIcon from '@mui/icons-material/Search';
import Paper from '@mui/material/Paper';
import Button from '@/components/ui/Button/Button';
import Card from '@/components/ui/Card/Card';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { getInitials } from '@/lib/utils';
import { tenantRoute } from '@/lib/tenant-path';
import { PERMISSIONS, userHasJobPermission } from '@/lib/permissions';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { useUsers } from '@/features/admin/users/hooks/useUsers';
import { useTeams } from '@/features/admin/teams/hooks/useTeams';
import type { TenantUser } from '@/features/admin/users/types/users.types';
import { useCreateProject } from '../hooks/useCreateProject';
import { useUpdateProject } from '../hooks/useUpdateProject';
import { useProjectMetaOptions } from '../hooks/useProjectMetaOptions';
import type { Project } from '../types/projects.types';

const EMPTY_USERS: TenantUser[] = [];
const AVATAR_COLORS = ['#5B45F5', '#0EA5E9', '#10B981', '#F59E0B', '#E11D48', '#8B5CF6'];

function avatarColorFor(id: string): string {
  let sum = 0;
  for (const ch of id) sum += ch.charCodeAt(0);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}

interface Props {
  project?: Project | null;
  onCancel?: () => void;
  onSuccess?: (savedProject?: Project) => void;
  isModal?: boolean;
}

function buildInitialForm(project?: Project | null) {
  if (!project) {
    return {
      project_code: '',
      project_name: '',
      methodology_id: '',
      description: '',
      project_type_id: '',
      status_id: '',
      priority_id: '',
      health_status: 'On Track',
      start_date: new Date().toISOString().split('T')[0],
      end_date: '',
      project_owner_id: '',
      team_member_ids: [] as string[],
      team_ids: [] as string[],
      budget: '',
      billing_type: 'Fixed Price',
    };
  }

  return {
    project_code: project.project_code ?? project.key ?? '',
    project_name: project.project_name ?? project.name ?? '',
    methodology_id: project.methodology_id ?? '',
    description: project.description ?? '',
    project_type_id: project.project_type_id ?? '',
    status_id: project.status_id ?? '',
    priority_id: project.priority_id ?? '',
    health_status: project.health_status ?? 'On Track',
    start_date: project.start_date ?? '',
    end_date: project.end_date ?? '',
    project_owner_id: project.project_owner_id ?? '',
    team_member_ids: project.team_member_ids ?? [],
    team_ids: (project.teams ?? []).map((t) => t.team_id),
    budget: project.budget != null ? String(project.budget) : '',
    billing_type: project.billing_type ?? 'Fixed Price',
  };
}

export default function NewProjectForm({ project, onCancel, onSuccess, isModal = false }: Props) {
  const router = useRouter();
  const toast = useToast();
  const { user, isLoading: permsLoading, canAny } = useTenantPermissions();
  const slug = user?.tenantSlug ?? '';

  const isEdit = Boolean(project);
  const canSubmitProject = isEdit ? canAny(PERMISSIONS.projectsUpdate) : canAny(PERMISSIONS.projectsCreate);
  const accessDenied = !isEdit && !isModal && !permsLoading && !canSubmitProject;

  const { data: meta, isLoading: metaLoading } = useProjectMetaOptions();
  const { data: usersData } = useUsers(
    { page: 1, limit: 100, search: '', role: 'all', status: 'active' },
    { enabled: canAny(PERMISSIONS.usersView) },
  );
  const { data: teamsList = [] } = useTeams();
  const createMutation = useCreateProject();
  const updateMutation = useUpdateProject();
  const isPending = isEdit ? updateMutation.isPending : createMutation.isPending;

  const [form, setForm] = useState(() => buildInitialForm(project));
  const [memberSearch, setMemberSearch] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (project) {
      setForm(buildInitialForm(project));
      setError('');
    }
  }, [project]);

  const eligibleOwners = useMemo(
    () =>
      (meta?.users ?? []).filter((u) =>
        userHasJobPermission(u, [...PERMISSIONS.projectsCreate, ...PERMISSIONS.projectsManage]),
      ),
    [meta?.users],
  );

  useEffect(() => {
    if (meta && !isEdit) {
      const defaultOwner =
        eligibleOwners.find((u) => u.id === user?.id)?.id ||
        eligibleOwners[0]?.id ||
        user?.id ||
        meta.users[0]?.id ||
        '';
      setForm((prev) => ({
        ...prev,
        methodology_id: prev.methodology_id || meta.methodologies[0]?.id || '',
        status_id: prev.status_id || meta.statuses[0]?.id || '',
        priority_id:
          prev.priority_id ||
          meta.priorities.find((p) => p.name.toLowerCase() === 'medium')?.id ||
          meta.priorities[0]?.id ||
          '',
        project_type_id: prev.project_type_id || meta.types[0]?.id || '',
        project_owner_id: prev.project_owner_id || defaultOwner,
      }));
    }
  }, [meta, eligibleOwners, user, isEdit]);

  useEffect(() => {
    if (!meta || !isEdit || !form.health_status) return;
    const match = meta.health_statuses.find(
      (h) => h.toLowerCase() === form.health_status.toLowerCase(),
    );
    if (match && match !== form.health_status) {
      setForm((prev) => ({ ...prev, health_status: match }));
    }
  }, [meta, isEdit, form.health_status]);

  const directoryMembers = useMemo(() => {
    const richUsers = usersData?.items ?? EMPTY_USERS;
    if (richUsers.length > 0) {
      return richUsers.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role || 'Member',
      }));
    }
    return (meta?.users ?? []).map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: 'Member',
    }));
  }, [usersData?.items, meta?.users]);

  const teamCoveredMemberIds = useMemo(() => {
    const ids = new Set<string>();
    const selectedTeamSet = new Set(form.team_ids);
    for (const t of teamsList) {
      if (!selectedTeamSet.has(t.id)) continue;
      for (const m of t.members ?? []) {
        if (m?.user_id) ids.add(m.user_id);
      }
    }
    return ids;
  }, [teamsList, form.team_ids]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return directoryMembers.filter((m) => {
      if (teamCoveredMemberIds.has(m.id)) return false;
      if (!q) return true;
      return `${m.name} ${m.email} ${m.role}`.toLowerCase().includes(q);
    });
  }, [directoryMembers, memberSearch, teamCoveredMemberIds]);

  const selectedMemberSet = useMemo(() => new Set(form.team_member_ids), [form.team_member_ids]);

  const toggleMember = (id: string) => {
    setForm((prev) => ({
      ...prev,
      team_member_ids: selectedMemberSet.has(id)
        ? prev.team_member_ids.filter((x) => x !== id)
        : [...prev.team_member_ids, id],
    }));
  };

  const handleCancel = () => {
    if (onCancel) {
      onCancel();
    } else {
      router.push(tenantRoute(slug, 'projects'));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.project_name.trim()) {
      setError('Project name is required');
      return;
    }
    if (form.start_date && form.end_date && form.end_date < form.start_date) {
      setError('End date cannot be earlier than start date');
      return;
    }
    const trimmedBudget = form.budget.trim();
    if (trimmedBudget) {
      const numericBudget = Number(trimmedBudget);
      if (Number.isNaN(numericBudget) || numericBudget < 0) {
        setError('Budget must be a valid non-negative number');
        return;
      }
    }
    setError('');

    if (isEdit && project) {
      updateMutation.mutate(
        {
          projectId: project.id,
          data: {
            project_code: form.project_code.trim() || null,
            project_name: form.project_name.trim(),
            name: form.project_name.trim(),
            description: form.description.trim() || null,
            methodology_id: form.methodology_id || null,
            project_type_id: form.project_type_id || null,
            status_id: form.status_id || null,
            priority_id: form.priority_id || null,
            health_status: form.health_status || null,
            start_date: form.start_date || null,
            end_date: form.end_date || null,
            project_owner_id: form.project_owner_id || null,
            team_member_ids: form.team_member_ids,
            team_ids: form.team_ids,
            budget: trimmedBudget ? Number(trimmedBudget) : null,
            billing_type: form.billing_type || null,
          },
        },
        {
          onSuccess: (updatedProject) => {
            toast.success(`Project "${form.project_name.trim()}" updated successfully`);
            if (onSuccess) {
              onSuccess(updatedProject);
            } else {
              router.push(tenantRoute(slug, `projects/${project.id}`));
            }
          },
          onError: (err) => {
            const msg = getErrorMessage(err);
            setError(msg);
            toast.error(msg);
          },
        },
      );
      return;
    }

    createMutation.mutate(
      {
        project_code: form.project_code.trim() || undefined,
        project_name: form.project_name.trim(),
        name: form.project_name.trim(),
        description: form.description || undefined,
        methodology_id: form.methodology_id || undefined,
        project_type_id: form.project_type_id || undefined,
        status_id: form.status_id || undefined,
        priority_id: form.priority_id || undefined,
        health_status: form.health_status || undefined,
        start_date: form.start_date || undefined,
        end_date: form.end_date || undefined,
        project_owner_id: form.project_owner_id || undefined,
        team_member_ids: form.team_member_ids,
        team_ids: form.team_ids,
        budget: trimmedBudget ? Number(trimmedBudget) : undefined,
        billing_type: form.billing_type || undefined,
      },
      {
        onSuccess: () => {
          toast.success(`Project "${form.project_name.trim()}" created successfully`);
          if (onSuccess) {
            onSuccess();
          } else {
            router.push(tenantRoute(slug, 'projects'));
          }
        },
        onError: (err) => {
          const msg = getErrorMessage(err);
          setError(msg);
          toast.error(msg);
        },
      },
    );
  };

  if (accessDenied) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 360, px: 2 }}>
        <Paper
          variant="outlined"
          sx={{
            maxWidth: 440,
            width: '100%',
            p: 4,
            textAlign: 'center',
            borderRadius: 3,
            display: 'grid',
            gap: 1.5,
            justifyItems: 'center',
          }}
        >
          <Box
            sx={{
              width: 48,
              height: 48,
              borderRadius: '50%',
              bgcolor: 'error.main',
              color: 'error.contrastText',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <LockOutlinedIcon />
          </Box>
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            Access Denied
          </Typography>
          <Typography sx={{ fontSize: 13.5, color: 'text.secondary' }}>
            Your role does not have permission to create projects.
          </Typography>
          <Button
            variant="contained"
            onClick={() => router.replace(tenantRoute(slug, 'projects'))}
            sx={{ mt: 1, textTransform: 'none', fontWeight: 600 }}
          >
            Back to Projects
          </Button>
        </Paper>
      </Box>
    );
  }

  if (metaLoading && !meta) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
        <CircularProgress size={28} />
      </Box>
    );
  }

  return (
    <Box component="form" noValidate onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2.5, width: '100%' }}>
      {/* Page Title Bar (full-page mode) */}
      {!isModal && (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.75 }}>
            <Box
              sx={{
                width: 44,
                height: 44,
                borderRadius: '12px',
                bgcolor: 'rgba(91, 69, 245, 0.12)',
                color: '#5B45F5',
                border: '1px solid rgba(91, 69, 245, 0.25)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <FolderOutlinedIcon />
            </Box>
            <Box>
              <Typography sx={{ fontSize: 22, fontWeight: 700, lineHeight: 1.2 }}>
                {isEdit ? 'Edit Project' : 'Create Project'}
              </Typography>
              <Typography sx={{ fontSize: 13.5, color: 'text.secondary', mt: 0.25 }}>
                {isEdit
                  ? 'Update project details, timeline, and team members.'
                  : 'Add a new project and assign the initial team members.'}
              </Typography>
            </Box>
          </Box>
          <Button
            variant="outlined"
            startIcon={<ArrowBackIcon sx={{ fontSize: 16 }} />}
            onClick={handleCancel}
            sx={{ py: 0.75, px: 2, fontSize: 13 }}
          >
            Back to Projects
          </Button>
        </Box>
      )}

      {error && <Alert severity="error">{error}</Alert>}

      {/* Card 1: Project Details */}
      <Card sx={{ p: isModal ? 2 : 3, display: 'grid', gap: 2.25, borderRadius: '12px' }}>
        <Typography sx={{ fontSize: 16, fontWeight: 700 }}>Project Details</Typography>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
          <Box>
            <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>Project Code</Typography>
            <TextField
              fullWidth
              size="small"
              placeholder="e.g. PR-009"
              value={form.project_code}
              onChange={(e) => setForm((f) => ({ ...f, project_code: e.target.value.toUpperCase() }))}
            />
          </Box>

          <Box>
            <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>Project Name *</Typography>
            <TextField
              fullWidth
              size="small"
              placeholder="e.g. Employee Portal Enhancements"
              value={form.project_name}
              onChange={(e) => setForm((f) => ({ ...f, project_name: e.target.value }))}
            />
          </Box>

          <Box>
            <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>Project Owner *</Typography>
            <FormControl size="small" fullWidth>
              <Select
                value={form.project_owner_id}
                onChange={(e) => setForm((f) => ({ ...f, project_owner_id: e.target.value }))}
                displayEmpty
                renderValue={(selected) => {
                  const owner = (meta?.users ?? []).find((u) => u.id === selected);
                  if (!owner) return <em>Select Owner</em>;
                  return (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Avatar sx={{ width: 22, height: 22, fontSize: 10, bgcolor: avatarColorFor(owner.id) }}>
                        {getInitials(owner.name)}
                      </Avatar>
                      <Typography sx={{ fontSize: 13.5, fontWeight: 500 }}>{owner.name}</Typography>
                    </Box>
                  );
                }}
              >
                {(eligibleOwners.length > 0 ? eligibleOwners : meta?.users ?? []).map((u) => (
                  <MenuItem key={u.id} value={u.id}>
                    {u.name} ({u.email})
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>

          <Box>
            <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>Project Type</Typography>
            <FormControl size="small" fullWidth>
              <Select
                value={form.project_type_id}
                onChange={(e) => setForm((f) => ({ ...f, project_type_id: e.target.value }))}
                displayEmpty
              >
                {(meta?.types ?? []).map((t) => (
                  <MenuItem key={t.id} value={t.id}>
                    {t.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>

          <Box>
            <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>Methodology *</Typography>
            <FormControl size="small" fullWidth>
              <Select
                value={form.methodology_id}
                onChange={(e) => setForm((f) => ({ ...f, methodology_id: e.target.value }))}
                displayEmpty
              >
                {(meta?.methodologies ?? []).map((m) => (
                  <MenuItem key={m.id} value={m.id}>
                    {m.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>

          <Box>
            <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>Status *</Typography>
            <FormControl size="small" fullWidth>
              <Select
                value={form.status_id}
                onChange={(e) => setForm((f) => ({ ...f, status_id: e.target.value }))}
                displayEmpty
              >
                {(meta?.statuses ?? []).map((s) => (
                  <MenuItem key={s.id} value={s.id}>
                    {s.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>

          <Box>
            <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>Priority *</Typography>
            <FormControl size="small" fullWidth>
              <Select
                value={form.priority_id}
                onChange={(e) => setForm((f) => ({ ...f, priority_id: e.target.value }))}
                displayEmpty
              >
                {(meta?.priorities ?? []).map((p) => (
                  <MenuItem key={p.id} value={p.id}>
                    {p.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>

          <Box>
            <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>Health Status</Typography>
            <FormControl size="small" fullWidth>
              <Select
                value={form.health_status}
                onChange={(e) => setForm((f) => ({ ...f, health_status: e.target.value }))}
              >
                {(meta?.health_statuses ?? ['On Track', 'Needs Attention', 'At Risk', 'Delayed']).map((h) => (
                  <MenuItem key={h} value={h}>
                    {h}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>

          <Box>
            <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>Budget</Typography>
            <TextField
              fullWidth
              size="small"
              placeholder="e.g. 50000.00"
              value={form.budget}
              onChange={(e) => setForm((f) => ({ ...f, budget: e.target.value }))}
            />
          </Box>

          <Box>
            <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>Billing Type</Typography>
            <FormControl size="small" fullWidth>
              <Select
                value={form.billing_type}
                onChange={(e) => setForm((f) => ({ ...f, billing_type: e.target.value }))}
              >
                {(meta?.billing_types ?? ['Fixed Price', 'Time & Material', 'Non-Billable', 'Retainer']).map((b) => (
                  <MenuItem key={b} value={b}>
                    {b}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
        </Box>

        <Box>
          <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>Description</Typography>
          <TextField
            fullWidth
            multiline
            minRows={3}
            placeholder="Detailed description of project scope and deliverables..."
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          />
        </Box>
      </Card>

      {/* Card 2: Project Timeline */}
      <Card sx={{ p: isModal ? 2 : 3, display: 'grid', gap: 2, borderRadius: '12px' }}>
        <Typography sx={{ fontSize: 16, fontWeight: 700 }}>Project Timeline</Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
          <Box>
            <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>Start Date *</Typography>
            <TextField
              fullWidth
              size="small"
              type="date"
              value={form.start_date}
              onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
              slotProps={{ inputLabel: { shrink: true } }}
            />
          </Box>
          <Box>
            <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>End Date</Typography>
            <TextField
              fullWidth
              size="small"
              type="date"
              value={form.end_date}
              onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))}
              slotProps={{ inputLabel: { shrink: true } }}
            />
          </Box>
        </Box>
      </Card>

      {/* Card 3: Assign Team Members */}
      <Card sx={{ p: isModal ? 2 : 3, display: 'grid', gap: 2, borderRadius: '12px' }}>
        <Typography sx={{ fontSize: 16, fontWeight: 700 }}>Assign Team Members</Typography>
        <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: -1 }}>
          Only the project owner, assigned members, assigned teams, and workspace admins can access this project and its test workspace.
        </Typography>

        <Box sx={{ display: 'grid', gap: 1.5 }}>
          <Typography sx={{ fontSize: 13, fontWeight: 600 }}>Team Members</Typography>
          <TextField
            size="small"
            fullWidth
            placeholder="Search employee by name or email..."
            value={memberSearch}
            onChange={(e) => setMemberSearch(e.target.value)}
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

          {form.team_member_ids.length > 0 && (
            <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
              {form.team_member_ids.map((id) => {
                const m = directoryMembers.find((u) => u.id === id);
                const label = m?.name || id;
                return (
                  <Chip
                    key={id}
                    size="small"
                    avatar={
                      <Avatar sx={{ bgcolor: `${avatarColorFor(id)} !important`, color: '#fff !important' }}>
                        {getInitials(label)}
                      </Avatar>
                    }
                    label={label}
                    onDelete={() => toggleMember(id)}
                    variant="outlined"
                    sx={{ fontWeight: 500 }}
                  />
                );
              })}
            </Box>
          )}

          <TableContainer
            sx={{
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: '10px',
              maxHeight: 240,
            }}
          >
            <Table size="small" stickyHeader>
              <TableBody>
                {filteredMembers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} sx={{ py: 3, textAlign: 'center', color: 'text.secondary' }}>
                      No matching employees found.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredMembers.map((m) => {
                    const checked = selectedMemberSet.has(m.id);
                    return (
                      <TableRow
                        key={m.id}
                        hover
                        onClick={() => toggleMember(m.id)}
                        sx={{
                          cursor: 'pointer',
                          bgcolor: checked ? 'rgba(91, 69, 245, 0.08)' : 'transparent',
                        }}
                      >
                        <TableCell padding="checkbox">
                          <Checkbox
                            size="small"
                            checked={checked}
                            onClick={(e) => e.stopPropagation()}
                            onChange={() => toggleMember(m.id)}
                            slotProps={{ input: { 'aria-label': `Select ${m.name}` } }}
                          />
                        </TableCell>
                        <TableCell>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                            <Avatar sx={{ width: 28, height: 28, fontSize: 11, bgcolor: avatarColorFor(m.id) }}>
                              {getInitials(m.name)}
                            </Avatar>
                            <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>{m.name}</Typography>
                          </Box>
                        </TableCell>
                        <TableCell sx={{ fontSize: 13, color: 'text.secondary' }}>{m.email}</TableCell>
                        <TableCell sx={{ fontSize: 12.5, color: 'text.secondary' }} align="right">
                          {m.role}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>

        <Box>
          <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>Assigned Teams / Squads</Typography>
          <FormControl size="small" fullWidth>
            <Select
              multiple
              value={form.team_ids}
              onChange={(e) => {
                const val = typeof e.target.value === 'string' ? e.target.value.split(',') : e.target.value;
                const nextTeamSet = new Set(val);
                const coveredIds = new Set<string>();
                for (const t of teamsList) {
                  if (!nextTeamSet.has(t.id)) continue;
                  for (const m of t.members ?? []) {
                    if (m?.user_id) coveredIds.add(m.user_id);
                  }
                }
                setForm((f) => ({
                  ...f,
                  team_ids: val,
                  team_member_ids: f.team_member_ids.filter((id) => !coveredIds.has(id)),
                }));
              }}
              input={<OutlinedInput />}
              displayEmpty
              renderValue={(selected) => {
                if (selected.length === 0) {
                  return (
                    <Typography sx={{ color: 'text.secondary', fontSize: 13 }}>
                      Select teams (optional)...
                    </Typography>
                  );
                }
                return (
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                    {selected.map((val) => {
                      const teamObj = meta?.teams?.find((t) => t.id === val);
                      return (
                        <Chip
                          key={val}
                          label={teamObj?.name || val}
                          size="small"
                          color="primary"
                          variant="outlined"
                          sx={{ height: 22, fontSize: 11 }}
                        />
                      );
                    })}
                  </Box>
                );
              }}
            >
              {(meta?.teams ?? []).map((t) => (
                <MenuItem key={t.id} value={t.id}>
                  {t.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>
      </Card>

      {/* Bottom Footer Actions */}
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5, pt: 0.5 }}>
        <Button variant="outlined" onClick={handleCancel} sx={{ py: 0.9, px: 2.5, fontSize: 13.5 }}>
          Cancel
        </Button>
        <Button
          type="submit"
          loading={isPending}
          sx={{
            py: 0.9,
            px: 3,
            fontSize: 13.5,
            bgcolor: '#5B45F5',
            '&:hover': { bgcolor: '#4C38DC' },
          }}
        >
          {isEdit ? 'Save Changes' : 'Create Project'}
        </Button>
      </Box>
    </Box>
  );
}
