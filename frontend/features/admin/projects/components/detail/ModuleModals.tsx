'use client';

import { useEffect, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createProjectModule, deleteProjectModule, updateProjectModule } from '@/api/projects.api';
import { useToast } from '@/components/feedback/Toast/Toast';
import Modal from '@/components/ui/Modal/Modal';
import Select from '@/components/ui/Select/Select';
import { getErrorMessage } from '@/lib/api-error';
import { queryKeys } from '@/lib/query-keys';
import type { TenantUser } from '@/features/admin/users/types/users.types';
import type { Milestone, ProjectMetaOption, ProjectModule, Sprint } from '../../types/projects.types';

interface AddModuleModalProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  isWaterfall: boolean;
  sprints: Sprint[];
  milestones: Milestone[];
  statuses: ProjectMetaOption[];
  members: TenantUser[];
  fixedSprint?: Sprint | null;
  fixedMilestone?: Milestone | null;
}

export function AddModuleModal({
  open,
  onClose,
  projectId,
  isWaterfall,
  sprints,
  milestones,
  statuses,
  members,
  fixedSprint,
  fixedMilestone,
}: AddModuleModalProps) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [moduleName, setModuleName] = useState('');
  const [moduleCode, setModuleCode] = useState('');
  const [description, setDescription] = useState('');
  const [parentId, setParentId] = useState('');
  const [statusId, setStatusId] = useState('');
  const [leadId, setLeadId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setModuleName('');
    setModuleCode('');
    setDescription('');
    setError('');
    if (fixedSprint) setParentId(fixedSprint.id);
    else if (fixedMilestone) setParentId(fixedMilestone.id);
    else setParentId(isWaterfall ? (milestones[0]?.id ?? '') : (sprints[0]?.id ?? ''));
    setStatusId(statuses[0]?.id ?? '');
    setLeadId('');
  }, [open, fixedSprint, fixedMilestone, isWaterfall, sprints, milestones, statuses]);

  const mutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => createProjectModule(projectId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'modules'] });
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'sprints'] });
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'milestones'] });
      queryClient.invalidateQueries({ queryKey: ['projects', 'detail', projectId] });
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.all });
      toast.success('Module created successfully');
      onClose();
    },
    onError: (err) => setError(getErrorMessage(err)),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!moduleName.trim()) {
      setError('Module name is required.');
      return;
    }
    const targetParent = fixedSprint?.id || fixedMilestone?.id || parentId;
    if (!targetParent) {
      setError(`Please select a ${isWaterfall ? 'milestone' : 'sprint'} for this module.`);
      return;
    }
    setError('');
    mutation.mutate({
      ...(isWaterfall ? { milestone_id: targetParent } : { sprint_id: targetParent }),
      module_name: moduleName.trim(),
      module_code: moduleCode.trim() || undefined,
      description: description.trim() || undefined,
      status_id: statusId || undefined,
      module_lead_id: leadId || undefined,
    });
  };

  const lockedParentName = fixedSprint?.sprint_name ?? fixedMilestone?.milestone_name ?? null;
  const parentOptions = (isWaterfall ? milestones : sprints).map((item) => ({
    value: item.id,
    label: 'sprint_name' in item ? item.sprint_name : item.milestone_name,
  }));

  return (
    <Modal open={open} onClose={onClose} title="Add Module" width={540}>
      <Box component="form" onSubmit={handleSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {lockedParentName && (
          <Alert severity="info" sx={{ borderRadius: '10px' }}>
            This module will be added to <strong>{lockedParentName}</strong>.
          </Alert>
        )}

        {error && (
          <Alert severity="error" sx={{ borderRadius: '10px' }}>
            {error}
          </Alert>
        )}

        {!lockedParentName && (
          <Select
            label={isWaterfall ? 'Milestone *' : 'Sprint *'}
            value={parentId}
            onChange={setParentId}
            options={parentOptions}
            placeholder={
              parentOptions.length === 0
                ? `Create a ${isWaterfall ? 'milestone' : 'sprint'} first`
                : `Select ${isWaterfall ? 'Milestone' : 'Sprint'}`
            }
          />
        )}

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField
            label="Module Name"
            required
            fullWidth
            size="small"
            value={moduleName}
            onChange={(e) => setModuleName(e.target.value)}
            placeholder="e.g. Authentication & RBAC"
          />
          <TextField
            label="Module Code"
            fullWidth
            size="small"
            value={moduleCode}
            onChange={(e) => setModuleCode(e.target.value)}
            placeholder="e.g. AUTH-01"
          />
        </Stack>

        <TextField
          label="Description"
          fullWidth
          multiline
          rows={3}
          size="small"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe module scope..."
        />

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <Select
            label="Status"
            value={statusId}
            onChange={setStatusId}
            options={statuses.map((s) => ({ value: s.id, label: s.name }))}
            placeholder="Default Status"
          />
          <Select
            label="Module Lead"
            value={leadId}
            onChange={setLeadId}
            options={[
              { value: '', label: 'Unassigned' },
              ...members.map((m) => ({ value: m.id, label: m.name || m.email })),
            ]}
            placeholder="Select Lead"
          />
        </Stack>

        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.25, pt: 1 }}>
          <Button variant="outlined" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={mutation.isPending}
            sx={{ bgcolor: '#5B45F5', '&:hover': { bgcolor: '#4B36E0' } }}
          >
            {mutation.isPending ? 'Creating...' : 'Create Module'}
          </Button>
        </Box>
      </Box>
    </Modal>
  );
}

interface EditModuleModalProps {
  moduleItem: ProjectModule | null;
  onClose: () => void;
  projectId: string;
  statuses: ProjectMetaOption[];
  members: TenantUser[];
}

export function EditModuleModal({
  moduleItem,
  onClose,
  projectId,
  statuses,
  members,
}: EditModuleModalProps) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [moduleName, setModuleName] = useState('');
  const [moduleCode, setModuleCode] = useState('');
  const [description, setDescription] = useState('');
  const [statusId, setStatusId] = useState('');
  const [leadId, setLeadId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!moduleItem) return;
    setModuleName(moduleItem.module_name);
    setModuleCode(moduleItem.module_code ?? '');
    setDescription(moduleItem.description ?? '');
    setStatusId(moduleItem.status_id ?? statuses[0]?.id ?? '');
    setLeadId(moduleItem.module_lead_id ?? '');
    setError('');
  }, [moduleItem, statuses]);

  const mutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
      updateProjectModule(projectId, id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'modules'] });
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'sprints'] });
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'milestones'] });
      toast.success('Module updated successfully');
      onClose();
    },
    onError: (err) => setError(getErrorMessage(err)),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!moduleItem) return;
    if (!moduleName.trim()) {
      setError('Module name is required.');
      return;
    }
    setError('');
    mutation.mutate({
      id: moduleItem.id,
      data: {
        module_name: moduleName.trim(),
        module_code: moduleCode.trim() || null,
        description: description.trim() || null,
        status_id: statusId || undefined,
        module_lead_id: leadId || null,
      },
    });
  };

  return (
    <Modal open={Boolean(moduleItem)} onClose={onClose} title="Edit Module" width={540}>
      <Box component="form" onSubmit={handleSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {error && (
          <Alert severity="error" sx={{ borderRadius: '10px' }}>
            {error}
          </Alert>
        )}

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField
            label="Module Name"
            required
            fullWidth
            size="small"
            value={moduleName}
            onChange={(e) => setModuleName(e.target.value)}
          />
          <TextField
            label="Module Code"
            fullWidth
            size="small"
            value={moduleCode}
            onChange={(e) => setModuleCode(e.target.value)}
          />
        </Stack>

        <TextField
          label="Description"
          fullWidth
          multiline
          rows={3}
          size="small"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <Select
            label="Status"
            value={statusId}
            onChange={setStatusId}
            options={statuses.map((s) => ({ value: s.id, label: s.name }))}
            placeholder="Select Status"
          />
          <Select
            label="Module Lead"
            value={leadId}
            onChange={setLeadId}
            options={[
              { value: '', label: 'Unassigned' },
              ...members.map((m) => ({ value: m.id, label: m.name || m.email })),
            ]}
            placeholder="Select Lead"
          />
        </Stack>

        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.25, pt: 1 }}>
          <Button variant="outlined" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={mutation.isPending}
            sx={{ bgcolor: '#5B45F5', '&:hover': { bgcolor: '#4B36E0' } }}
          >
            {mutation.isPending ? 'Saving...' : 'Save Changes'}
          </Button>
        </Box>
      </Box>
    </Modal>
  );
}

interface DeleteModuleDialogProps {
  moduleItem: ProjectModule | null;
  onClose: () => void;
  projectId: string;
}

export function DeleteModuleDialog({ moduleItem, onClose, projectId }: DeleteModuleDialogProps) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const mutation = useMutation({
    mutationFn: (id: string) => deleteProjectModule(projectId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'modules'] });
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'sprints'] });
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'milestones'] });
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'issues'] });
      queryClient.invalidateQueries({ queryKey: ['projects', 'detail', projectId] });
      toast.success('Module deleted successfully');
      onClose();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  return (
    <Dialog open={Boolean(moduleItem)} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>Delete Module</DialogTitle>
      <DialogContent>
        <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
          Delete module <strong>{moduleItem?.module_name}</strong>? Linked test cases and issues will stay in the project without this module tag.
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button variant="outlined" onClick={onClose} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button
          variant="contained"
          color="error"
          disabled={mutation.isPending || !moduleItem}
          onClick={() => moduleItem && mutation.mutate(moduleItem.id)}
        >
          {mutation.isPending ? 'Deleting...' : 'Delete Module'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
