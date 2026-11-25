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
import {
  createProjectMilestone,
  createProjectSprint,
  deleteProjectSprint,
  updateProjectSprint,
} from '@/api/projects.api';
import { useToast } from '@/components/feedback/Toast/Toast';
import DatePickerField from '@/components/ui/DatePickerField/DatePickerField';
import Modal from '@/components/ui/Modal/Modal';
import Select from '@/components/ui/Select/Select';
import { getErrorMessage } from '@/lib/api-error';
import { queryKeys } from '@/lib/query-keys';
import type { ProjectMetaOption, Sprint } from '../../types/projects.types';

interface CreateSprintModalProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  statuses: ProjectMetaOption[];
}

export function CreateSprintModal({ open, onClose, projectId, statuses }: CreateSprintModalProps) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [name, setName] = useState('');
  const [goal, setGoal] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [statusId, setStatusId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setName('');
    setGoal('');
    setStartDate('');
    setEndDate('');
    setStatusId(statuses[0]?.id ?? '');
    setError('');
  }, [open, statuses]);

  const mutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => createProjectSprint(projectId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'sprints'] });
      queryClient.invalidateQueries({ queryKey: ['projects', 'detail', projectId] });
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.all });
      toast.success('Sprint created successfully');
      onClose();
    },
    onError: (err) => setError(getErrorMessage(err)),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Sprint name is required.');
      return;
    }
    if (!startDate || !endDate) {
      setError('Start date and end date are required.');
      return;
    }
    if (endDate < startDate) {
      setError('End date cannot be earlier than start date.');
      return;
    }
    setError('');
    mutation.mutate({
      sprint_name: name.trim(),
      goal: goal.trim() || undefined,
      start_date: startDate,
      end_date: endDate,
      status_id: statusId || undefined,
    });
  };

  return (
    <Modal open={open} onClose={onClose} title="Create Sprint" width={540}>
      <Box component="form" onSubmit={handleSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {error && <Alert severity="error" sx={{ borderRadius: '10px' }}>{error}</Alert>}

        <TextField
          label="Sprint Name"
          required
          fullWidth
          size="small"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Sprint 2 - Checkout Flow"
        />

        <TextField
          label="Sprint Goal"
          fullWidth
          multiline
          rows={2}
          size="small"
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          placeholder="Key objective for this sprint..."
        />

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <DatePickerField
            label="Start Date *"
            value={startDate}
            onChange={setStartDate}
            size="small"
            fullWidth
          />
          <DatePickerField
            label="End Date *"
            value={endDate}
            onChange={setEndDate}
            minDate={startDate || undefined}
            size="small"
            fullWidth
          />
        </Stack>

        <Select
          label="Status"
          value={statusId}
          onChange={setStatusId}
          options={statuses.map((s) => ({ value: s.id, label: s.name }))}
          placeholder="Default Status"
        />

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
            {mutation.isPending ? 'Creating...' : 'Create Sprint'}
          </Button>
        </Box>
      </Box>
    </Modal>
  );
}

interface EditSprintModalProps {
  sprint: Sprint | null;
  onClose: () => void;
  projectId: string;
  statuses: ProjectMetaOption[];
  onUpdated?: (updated: Sprint) => void;
}

export function EditSprintModal({
  sprint,
  onClose,
  projectId,
  statuses,
  onUpdated,
}: EditSprintModalProps) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [name, setName] = useState('');
  const [goal, setGoal] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [statusId, setStatusId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!sprint) return;
    setName(sprint.sprint_name);
    setGoal(sprint.goal ?? '');
    setStartDate(sprint.start_date);
    setEndDate(sprint.end_date);
    setStatusId(sprint.status_id ?? statuses[0]?.id ?? '');
    setError('');
  }, [sprint, statuses]);

  const mutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      updateProjectSprint(projectId, id, payload),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'sprints'] });
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'issues'] });
      queryClient.invalidateQueries({ queryKey: ['projects', 'detail', projectId] });
      toast.success('Sprint updated successfully');
      const nextSprint = updated as unknown as Sprint | undefined;
      if (nextSprint) onUpdated?.(nextSprint);
      onClose();
    },
    onError: (err) => setError(getErrorMessage(err)),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sprint) return;
    if (!name.trim()) {
      setError('Sprint name is required.');
      return;
    }
    if (!startDate || !endDate) {
      setError('Start date and end date are required.');
      return;
    }
    if (endDate < startDate) {
      setError('End date cannot be earlier than start date.');
      return;
    }
    setError('');
    mutation.mutate({
      id: sprint.id,
      payload: {
        sprint_name: name.trim(),
        goal: goal.trim(),
        start_date: startDate,
        end_date: endDate,
        status_id: statusId || undefined,
      },
    });
  };

  return (
    <Modal open={Boolean(sprint)} onClose={onClose} title="Edit Sprint" width={540}>
      <Box component="form" onSubmit={handleSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {error && <Alert severity="error" sx={{ borderRadius: '10px' }}>{error}</Alert>}

        <TextField
          label="Sprint Name"
          required
          fullWidth
          size="small"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />

        <TextField
          label="Sprint Goal"
          fullWidth
          multiline
          rows={2}
          size="small"
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
        />

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <DatePickerField
            label="Start Date *"
            value={startDate}
            onChange={setStartDate}
            size="small"
            fullWidth
          />
          <DatePickerField
            label="End Date *"
            value={endDate}
            onChange={setEndDate}
            minDate={startDate || undefined}
            size="small"
            fullWidth
          />
        </Stack>

        <Select
          label="Status"
          value={statusId}
          onChange={setStatusId}
          options={statuses.map((s) => ({ value: s.id, label: s.name }))}
          placeholder="Select Status"
        />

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

interface DeleteSprintDialogProps {
  sprint: Sprint | null;
  onClose: () => void;
  projectId: string;
  onDeleted?: (deletedId: string) => void;
}

export function DeleteSprintDialog({
  sprint,
  onClose,
  projectId,
  onDeleted,
}: DeleteSprintDialogProps) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const mutation = useMutation({
    mutationFn: (id: string) => deleteProjectSprint(projectId, id),
    onSuccess: (_, deletedId) => {
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'sprints'] });
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'modules'] });
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'issues'] });
      queryClient.invalidateQueries({ queryKey: ['projects', 'detail', projectId] });
      toast.success('Sprint deleted successfully');
      onDeleted?.(deletedId);
      onClose();
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });

  return (
    <Dialog open={Boolean(sprint)} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>Delete Sprint</DialogTitle>
      <DialogContent>
        <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
          Delete sprint <strong>{sprint?.sprint_name}</strong>? This action cannot be undone.
        </Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button variant="outlined" onClick={onClose} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button
          variant="contained"
          color="error"
          disabled={mutation.isPending || !sprint}
          onClick={() => sprint && mutation.mutate(sprint.id)}
        >
          {mutation.isPending ? 'Deleting...' : 'Delete Sprint'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

interface CreateMilestoneModalProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  statuses: ProjectMetaOption[];
}

export function CreateMilestoneModal({
  open,
  onClose,
  projectId,
  statuses,
}: CreateMilestoneModalProps) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [plannedStart, setPlannedStart] = useState('');
  const [plannedEnd, setPlannedEnd] = useState('');
  const [statusId, setStatusId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setName('');
    setDescription('');
    setPlannedStart('');
    setPlannedEnd('');
    setStatusId(statuses[0]?.id ?? '');
    setError('');
  }, [open, statuses]);

  const mutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => createProjectMilestone(projectId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'milestones'] });
      queryClient.invalidateQueries({ queryKey: ['projects', 'detail', projectId] });
      toast.success('Milestone created successfully');
      onClose();
    },
    onError: (err) => setError(getErrorMessage(err)),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Milestone name is required.');
      return;
    }
    if (!plannedStart || !plannedEnd) {
      setError('Planned start and end dates are required.');
      return;
    }
    if (plannedEnd < plannedStart) {
      setError('Planned end date cannot be earlier than planned start date.');
      return;
    }
    setError('');
    mutation.mutate({
      milestone_name: name.trim(),
      description: description.trim() || undefined,
      planned_start_date: plannedStart,
      planned_end_date: plannedEnd,
      status_id: statusId || undefined,
    });
  };

  return (
    <Modal open={open} onClose={onClose} title="Create Milestone" width={540}>
      <Box component="form" onSubmit={handleSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {error && <Alert severity="error" sx={{ borderRadius: '10px' }}>{error}</Alert>}

        <TextField
          label="Milestone Name"
          required
          fullWidth
          size="small"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Phase 1 - Design Signoff"
        />

        <TextField
          label="Description"
          fullWidth
          multiline
          rows={2}
          size="small"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Deliverables for this milestone..."
        />

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <DatePickerField
            label="Planned Start *"
            value={plannedStart}
            onChange={setPlannedStart}
            size="small"
            fullWidth
          />
          <DatePickerField
            label="Planned End *"
            value={plannedEnd}
            onChange={setPlannedEnd}
            minDate={plannedStart || undefined}
            size="small"
            fullWidth
          />
        </Stack>

        <Select
          label="Status"
          value={statusId}
          onChange={setStatusId}
          options={statuses.map((s) => ({ value: s.id, label: s.name }))}
          placeholder="Default Status"
        />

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
            {mutation.isPending ? 'Creating...' : 'Create Milestone'}
          </Button>
        </Box>
      </Box>
    </Modal>
  );
}
