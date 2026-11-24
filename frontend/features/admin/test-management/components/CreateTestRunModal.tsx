'use client';

import { useState, useEffect } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import Select from '@mui/material/Select';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { useProjects } from '@/features/admin/projects/hooks/useProjects';
import { useUsers } from '@/features/admin/users/hooks/useUsers';
import { useCreateTestRun } from '../hooks/useRunMutations';

const ENVIRONMENTS = ['Staging', 'Production', 'QA', 'Development'];

interface Props {
  projectId?: string;
  open: boolean;
  onClose: () => void;
}

export default function CreateTestRunModal({ projectId, open, onClose }: Props) {
  const toast = useToast();
  const mutation = useCreateTestRun();

  const { data: projectsData } = useProjects(
    { page: 1, limit: 100, search: '', status: 'all' },
    { enabled: open },
  );
  const { data: usersData } = useUsers(
    { page: 1, limit: 100, search: '', role: 'all', status: 'all' },
    { enabled: open },
  );
  const projects = projectsData?.items ?? [];
  const users = usersData?.items ?? [];

  const [form, setForm] = useState({
    project_id: projectId || '',
    name: '',
    description: '',
    environment: 'Staging',
    assigned_to_user_id: '',
  });
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setForm((prev) => ({
      ...prev,
      project_id: projectId || prev.project_id || projects[0]?.id || '',
    }));
  }, [open, projectId, projects]);

  const handleClose = () => {
    setForm({
      project_id: projectId || projects[0]?.id || '',
      name: '',
      description: '',
      environment: 'Staging',
      assigned_to_user_id: '',
    });
    setError('');
    mutation.reset();
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.project_id) {
      setError('Project is required to create a test run');
      return;
    }
    if (!form.name.trim()) {
      setError('Test run name is required');
      return;
    }
    setError('');
    mutation.mutate(
      {
        project_id: form.project_id,
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        environment: form.environment.trim() || 'Staging',
        assigned_to_user_id: form.assigned_to_user_id || undefined,
      },
      {
        onSuccess: () => {
          toast.success(`Test run "${form.name}" created`);
          handleClose();
        },
        onError: (err) => {
          const msg = getErrorMessage(err);
          setError(msg);
          toast.error(msg);
        },
      }
    );
  };

  return (
    <Modal open={open} onClose={handleClose} title="Create Test Run" width={540}>
      <Box component="form" noValidate onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2.5 }}>
        {(error || mutation.isError) && (
          <Alert severity="error">{error || getErrorMessage(mutation.error)}</Alert>
        )}

        <FormControl size="small" fullWidth required>
          <InputLabel>Project *</InputLabel>
          <Select
            label="Project *"
            value={form.project_id}
            onChange={(e) => setForm((f) => ({ ...f, project_id: e.target.value as string }))}
          >
            {projects.map((p) => (
              <MenuItem key={p.id} value={p.id}>
                {p.name} {p.key ? `(${p.key})` : ''}
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        <TextField
          label="Run Name *"
          fullWidth
          size="small"
          placeholder="e.g. Sprint 24 Regression"
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
        />

        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
          <FormControl size="small" fullWidth>
            <InputLabel>Environment</InputLabel>
            <Select
              label="Environment"
              value={form.environment}
              onChange={(e) => setForm((f) => ({ ...f, environment: e.target.value as string }))}
            >
              {ENVIRONMENTS.map((env) => (
                <MenuItem key={env} value={env}>
                  {env}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl size="small" fullWidth>
            <InputLabel>Assign Runner</InputLabel>
            <Select
              label="Assign Runner"
              value={form.assigned_to_user_id}
              onChange={(e) => setForm((f) => ({ ...f, assigned_to_user_id: e.target.value as string }))}
            >
              <MenuItem value="">
                <em>Unassigned</em>
              </MenuItem>
              {users.map((u) => (
                <MenuItem key={u.id} value={u.id}>
                  {u.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>

        <TextField
          label="Description"
          fullWidth
          size="small"
          multiline
          minRows={3}
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
        />

        <ModalActions onCancel={handleClose} submitLabel="Create Run" loading={mutation.isPending} />
      </Box>
    </Modal>
  );
}
