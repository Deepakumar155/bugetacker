'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import Select from '@mui/material/Select';
import OutlinedInput from '@mui/material/OutlinedInput';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import Alert from '@mui/material/Alert';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import Card from '@/components/ui/Card/Card';
import Button from '@/components/ui/Button/Button';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { useCreateProject } from '../hooks/useCreateProject';
import { useProjectMetaOptions } from '../hooks/useProjectMetaOptions';
import { tenantRoute } from '@/lib/tenant-path';
import { useTenantCurrentUser } from '@/features/admin/auth/hooks/useTenantCurrentUser';

interface Props {
  onCancel?: () => void;
  onSuccess?: () => void;
  isModal?: boolean;
}

export default function NewProjectForm({ onCancel, onSuccess, isModal = false }: Props) {
  const router = useRouter();
  const toast = useToast();
  const { data: user } = useTenantCurrentUser();
  const slug = user?.tenantSlug ?? '';

  const { data: meta, isLoading: metaLoading } = useProjectMetaOptions();
  const createMutation = useCreateProject();

  const [form, setForm] = useState({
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
  });

  const [error, setError] = useState('');

  // Auto-select defaults when meta loads
  useEffect(() => {
    if (meta) {
      setForm((prev) => ({
        ...prev,
        methodology_id: prev.methodology_id || meta.methodologies[0]?.id || '',
        status_id: prev.status_id || meta.statuses[0]?.id || '',
        priority_id: prev.priority_id || meta.priorities.find((p) => p.name.toLowerCase() === 'medium')?.id || meta.priorities[0]?.id || '',
        project_type_id: prev.project_type_id || meta.types[0]?.id || '',
        project_owner_id: prev.project_owner_id || user?.id || meta.users[0]?.id || '',
      }));
    }
  }, [meta, user]);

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
    setError('');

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
        budget: form.budget ? Number(form.budget) : undefined,
        billing_type: form.billing_type || undefined,
      },
      {
        onSuccess: () => {
          toast.success(`Project "${form.project_name}" created successfully`);
          if (onSuccess) {
            onSuccess();
          } else {
            router.push(tenantRoute(slug, 'projects'));
          }
        },
        onError: (err) => {
          setError(getErrorMessage(err));
          toast.error(getErrorMessage(err));
        },
      }
    );
  };

  return (
    <Box component="form" noValidate onSubmit={handleSubmit} sx={{ display: 'grid', gap: 3.5, width: '100%' }}>
      {/* Top Header Bar matching screenshot */}
      {!isModal && (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <IconButton onClick={handleCancel} size="small" sx={{ border: '1px solid', borderColor: 'divider' }}>
              <ArrowBackIcon fontSize="small" />
            </IconButton>
            <Box>
              <Typography sx={{ fontSize: 24, fontWeight: 700, lineHeight: 1.2 }}>New project</Typography>
              <Typography sx={{ fontSize: 13, color: 'text.secondary', mt: 0.25 }}>
                Create a project in your tenant.
              </Typography>
            </Box>
          </Box>
          <Box sx={{ display: 'flex', gap: 1.5 }}>
            <Button variant="outlined" onClick={handleCancel} sx={{ px: 2.5, py: 0.75 }}>
              Cancel
            </Button>
            <Button type="submit" loading={createMutation.isPending} sx={{ px: 2.5, py: 0.75 }}>
              Create project
            </Button>
          </Box>
        </Box>
      )}

      {error && <Alert severity="error">{error}</Alert>}

      <Card sx={{ p: isModal ? 1 : 4, display: 'grid', gap: 3 }}>
        {/* Row 1: Project code & Project name */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 3 }}>
          <Box>
            <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>Project code</Typography>
            <TextField
              fullWidth
              size="small"
              placeholder="e.g. TECH-001"
              value={form.project_code}
              onChange={(e) => setForm((f) => ({ ...f, project_code: e.target.value.toUpperCase() }))}
            />
          </Box>
          <Box>
            <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>Project name *</Typography>
            <TextField
              fullWidth
              size="small"
              placeholder="e.g. Mobile Banking App"
              value={form.project_name}
              onChange={(e) => setForm((f) => ({ ...f, project_name: e.target.value }))}
            />
          </Box>
        </Box>

        {/* Row 2: Methodology */}
        <Box>
          <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75, color: 'primary.main' }}>
            Methodology
          </Typography>
          <FormControl size="small" fullWidth>
            <Select
              value={form.methodology_id}
              onChange={(e) => setForm((f) => ({ ...f, methodology_id: e.target.value }))}
            >
              {(meta?.methodologies ?? []).map((m) => (
                <MenuItem key={m.id} value={m.id}>
                  {m.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.5 }}>
            Agile (epics/sprints) or Waterfall (phases/milestones)
          </Typography>
        </Box>

        {/* Row 3: Description */}
        <Box>
          <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>Description</Typography>
          <TextField
            fullWidth
            multiline
            minRows={3}
            placeholder="Detailed description of the project scope and deliverables..."
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          />
        </Box>

        {/* Row 4: Project Type, Status *, Priority */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' }, gap: 3 }}>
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
            <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>Status *</Typography>
            <FormControl size="small" fullWidth>
              <Select
                value={form.status_id}
                onChange={(e) => setForm((f) => ({ ...f, status_id: e.target.value }))}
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
            <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>Priority</Typography>
            <FormControl size="small" fullWidth>
              <Select
                value={form.priority_id}
                onChange={(e) => setForm((f) => ({ ...f, priority_id: e.target.value }))}
              >
                {(meta?.priorities ?? []).map((p) => (
                  <MenuItem key={p.id} value={p.id}>
                    {p.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
        </Box>

        {/* Row 5: Health Status, Start Date *, End Date */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' }, gap: 3 }}>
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

        {/* Row 6: Manager / Owner * & Team Members */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 3 }}>
          <Box>
            <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>Manager / Owner *</Typography>
            <FormControl size="small" fullWidth>
              <Select
                value={form.project_owner_id}
                onChange={(e) => setForm((f) => ({ ...f, project_owner_id: e.target.value }))}
              >
                {(meta?.users ?? []).map((u) => (
                  <MenuItem key={u.id} value={u.id}>
                    {u.name} ({u.email})
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>

          <Box>
            <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>Team Members</Typography>
            <FormControl size="small" fullWidth>
              <Select
                multiple
                value={form.team_member_ids}
                onChange={(e) => {
                  const val = typeof e.target.value === 'string' ? e.target.value.split(',') : e.target.value;
                  setForm((f) => ({ ...f, team_member_ids: val }));
                }}
                input={<OutlinedInput />}
                renderValue={(selected) => (
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                    {selected.map((val) => {
                      const userObj = meta?.users.find((u) => u.id === val);
                      return <Chip key={val} label={userObj?.name || val} size="small" sx={{ height: 22, fontSize: 11 }} />;
                    })}
                  </Box>
                )}
              >
                {(meta?.users ?? []).map((u) => (
                  <MenuItem key={u.id} value={u.id}>
                    {u.name} ({u.email})
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
        </Box>

        {/* Row 6.5: Assigned Teams / Squads */}
        <Box>
          <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.75 }}>Assigned Teams / Squads</Typography>
          <FormControl size="small" fullWidth>
            <Select
              multiple
              value={form.team_ids}
              onChange={(e) => {
                const val = typeof e.target.value === 'string' ? e.target.value.split(',') : e.target.value;
                setForm((f) => ({ ...f, team_ids: val }));
              }}
              input={<OutlinedInput />}
              displayEmpty
              renderValue={(selected) => {
                if (selected.length === 0) {
                  return <Typography sx={{ color: 'text.secondary', fontSize: 13 }}>Select teams (e.g. Frontend, Backend, QA)...</Typography>;
                }
                return (
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                    {selected.map((val) => {
                      const teamObj = meta?.teams?.find((t) => t.id === val);
                      return <Chip key={val} label={teamObj?.name || val} size="small" color="primary" variant="outlined" sx={{ height: 22, fontSize: 11 }} />;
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

        {/* Row 7: Budget & Billing Type */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 3 }}>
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

        {isModal && (
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5, mt: 2 }}>
            <Button variant="outlined" onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit" loading={createMutation.isPending}>
              Create Project
            </Button>
          </Box>
        )}
      </Card>
    </Box>
  );
}
