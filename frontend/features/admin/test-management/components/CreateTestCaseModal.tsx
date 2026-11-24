'use client';

import { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import Select from '@mui/material/Select';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Chip from '@mui/material/Chip';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { useProjects } from '@/features/admin/projects/hooks/useProjects';
import { getMasterDataOptions } from '@/api/configuration.api';
import { useCreateTestCase } from '../hooks/useTestMutations';
import { useProjectHierarchy, isWaterfallMethodology } from '../hooks/useProjectHierarchy';

interface MasterOptionItem {
  id: string;
  code: string;
  display_name: string;
  color_hex?: string;
}

interface StepInput {
  action: string;
  expected_result: string;
  test_data: string;
}

interface Props {
  projectId?: string;
  defaultProjectId?: string;
  defaultSprintId?: string;
  defaultMilestoneId?: string;
  defaultModuleId?: string;
  open: boolean;
  onClose: () => void;
}

export default function CreateTestCaseModal({
  projectId,
  defaultProjectId,
  defaultSprintId,
  defaultMilestoneId,
  defaultModuleId,
  open,
  onClose,
}: Props) {
  const toast = useToast();
  const mutation = useCreateTestCase();

  const { data: projectsData } = useProjects(
    { page: 1, limit: 100, search: '', status: 'all' },
    { enabled: open },
  );
  const projects = projectsData?.items ?? [];

  const [targetProjectId, setTargetProjectId] = useState<string>('');
  const [targetSprintId, setTargetSprintId] = useState<string>('');
  const [targetMilestoneId, setTargetMilestoneId] = useState<string>('');
  const [targetModuleId, setTargetModuleId] = useState<string>('');

  const hierarchy = useProjectHierarchy(targetProjectId || undefined, {
    enabled: open && Boolean(targetProjectId),
  });

  const selectedProject = projects.find((p) => p.id === targetProjectId);
  const isWaterfall = isWaterfallMethodology(selectedProject?.methodology_name);

  const scopedModules = useMemo(() => {
    if (isWaterfall) {
      return targetMilestoneId
        ? hierarchy.modules.filter((m) => m.milestone_id === targetMilestoneId)
        : [];
    }
    return targetSprintId
      ? hierarchy.modules.filter((m) => m.sprint_id === targetSprintId)
      : [];
  }, [isWaterfall, targetMilestoneId, targetSprintId, hierarchy.modules]);

  useEffect(() => {
    if (!open) return;
    const initialProj = defaultProjectId || projectId || projects[0]?.id || '';
    setTargetProjectId(initialProj);
    setTargetSprintId(defaultSprintId || '');
    setTargetMilestoneId(defaultMilestoneId || '');
    setTargetModuleId(defaultModuleId || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    open,
    defaultProjectId,
    projectId,
    defaultSprintId,
    defaultMilestoneId,
    defaultModuleId,
  ]);

  useEffect(() => {
    if (open && !defaultProjectId && !projectId && !targetProjectId && projects[0]?.id) {
      setTargetProjectId(projects[0].id);
    }
  }, [open, defaultProjectId, projectId, targetProjectId, projects]);

  const [form, setForm] = useState({
    title: '',
    description: '',
    expected_results: '',
    priority_id: '',
    execution_type_id: '',
  });

  const { data: priorityOptions = [] } = useQuery({
    queryKey: ['master-data', 'options', 'PRIORITY'],
    queryFn: async () =>
      ((await getMasterDataOptions({ category: 'PRIORITY' })) as unknown as MasterOptionItem[]) ?? [],
    enabled: open,
  });

  const { data: executionTypeOptions = [] } = useQuery({
    queryKey: ['master-data', 'options', 'EXECUTION_TYPE'],
    queryFn: async () =>
      ((await getMasterDataOptions({ category: 'EXECUTION_TYPE' })) as unknown as MasterOptionItem[]) ?? [],
    enabled: open,
  });

  useEffect(() => {
    if (!open || priorityOptions.length === 0) return;
    setForm((prev) => {
      if (prev.priority_id && priorityOptions.some((o) => o.id === prev.priority_id)) return prev;
      const fallback = priorityOptions.find((o) => o.code === 'MEDIUM') ?? priorityOptions[0];
      return { ...prev, priority_id: fallback.id };
    });
  }, [open, priorityOptions]);

  useEffect(() => {
    if (!open || executionTypeOptions.length === 0) return;
    setForm((prev) => {
      if (prev.execution_type_id && executionTypeOptions.some((o) => o.id === prev.execution_type_id)) return prev;
      const fallback = executionTypeOptions.find((o) => o.code === 'MANUAL') ?? executionTypeOptions[0];
      return { ...prev, execution_type_id: fallback.id };
    });
  }, [open, executionTypeOptions]);

  const [steps, setSteps] = useState<StepInput[]>([
    { action: '', expected_result: '', test_data: '' },
  ]);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleProjectChange = (nextProjectId: string) => {
    setTargetProjectId(nextProjectId);
    setTargetSprintId('');
    setTargetMilestoneId('');
    setTargetModuleId('');
  };

  const handleAddStep = () => {
    setSteps((prev) => [...prev, { action: '', expected_result: '', test_data: '' }]);
  };

  const handleRemoveStep = (index: number) => {
    if (steps.length <= 1) {
      setSteps([{ action: '', expected_result: '', test_data: '' }]);
      return;
    }
    setSteps((prev) => prev.filter((_, i) => i !== index));
  };

  const handleStepChange = (index: number, field: keyof StepInput, value: string) => {
    setSteps((prev) =>
      prev.map((s, i) => (i === index ? { ...s, [field]: value } : s)),
    );
  };

  const handleClose = () => {
    setForm({
      title: '',
      description: '',
      expected_results: '',
      priority_id: '',
      execution_type_id: '',
    });
    setSteps([{ action: '', expected_result: '', test_data: '' }]);
    setTargetProjectId('');
    setTargetSprintId('');
    setTargetMilestoneId('');
    setTargetModuleId('');
    setError('');
    mutation.reset();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetProjectId) {
      setError('Project is required');
      return;
    }
    if (isWaterfall && !targetMilestoneId) {
      setError('Milestone is required');
      return;
    }
    if (!isWaterfall && !targetSprintId) {
      setError('Sprint is required');
      return;
    }
    if (!targetModuleId) {
      setError('Module is required');
      return;
    }
    if (!form.title.trim()) {
      setError('Title is required');
      return;
    }

    const formattedSteps = steps
      .filter((s) => s.action.trim().length > 0)
      .map((s, idx) => ({
        step_number: idx + 1,
        action: s.action.trim(),
        expected_result: s.expected_result.trim() || form.expected_results.trim() || 'Passed as expected',
        test_data: s.test_data.trim() || undefined,
      }));

    setError('');
    setSubmitting(true);

    try {
      await mutation.mutateAsync({
        title: form.title.trim(),
        project_id: targetProjectId,
        sprint_id: isWaterfall ? undefined : targetSprintId,
        milestone_id: isWaterfall ? targetMilestoneId : undefined,
        project_module_id: targetModuleId,
        description: form.description || undefined,
        expected_results: form.expected_results || undefined,
        priority_id: form.priority_id || undefined,
        execution_type_id: form.execution_type_id || undefined,
        steps: formattedSteps.length > 0 ? formattedSteps : undefined,
      });

      toast.success(`Test case "${form.title}" created with ${formattedSteps.length} steps`);
      handleClose();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const containers = isWaterfall ? hierarchy.milestones : hierarchy.sprints;
  const activeContainerId = isWaterfall ? targetMilestoneId : targetSprintId;

  return (
    <Modal open={open} onClose={handleClose} title="Create Test Case" width={700}>
      <Box component="form" noValidate onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2.25 }}>
        {(error || mutation.isError) && (
          <Alert severity="error">{error || getErrorMessage(mutation.error)}</Alert>
        )}

        {/* Cascading Hierarchy: Project -> Sprint/Milestone -> Module */}
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' } }}>
          <FormControl size="small" fullWidth required>
            <InputLabel>Project *</InputLabel>
            <Select
              label="Project *"
              value={targetProjectId}
              onChange={(e) => handleProjectChange(e.target.value as string)}
            >
              {projects.map((p) => (
                <MenuItem key={p.id} value={p.id}>
                  {p.name} {p.key ? `(${p.key})` : ''}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl size="small" fullWidth required disabled={!targetProjectId}>
            <InputLabel>{isWaterfall ? 'Milestone *' : 'Sprint *'}</InputLabel>
            <Select
              label={isWaterfall ? 'Milestone *' : 'Sprint *'}
              value={activeContainerId}
              onChange={(e) => {
                const val = e.target.value as string;
                if (isWaterfall) {
                  setTargetMilestoneId(val);
                  setTargetSprintId('');
                } else {
                  setTargetSprintId(val);
                  setTargetMilestoneId('');
                }
                setTargetModuleId('');
              }}
            >
              {containers.map((c) => (
                <MenuItem key={c.id} value={c.id}>
                  {isWaterfall
                    ? (c as typeof hierarchy.milestones[number]).milestone_name
                    : (c as typeof hierarchy.sprints[number]).sprint_name}
                </MenuItem>
              ))}
              {containers.length === 0 && (
                <MenuItem value="" disabled>
                  No {isWaterfall ? 'milestones' : 'sprints'} available
                </MenuItem>
              )}
            </Select>
          </FormControl>

          <FormControl size="small" fullWidth required disabled={!activeContainerId}>
            <InputLabel>Module *</InputLabel>
            <Select
              label="Module *"
              value={targetModuleId}
              onChange={(e) => setTargetModuleId(e.target.value as string)}
            >
              {scopedModules.map((m) => (
                <MenuItem key={m.id} value={m.id}>
                  {m.module_name}
                </MenuItem>
              ))}
              {scopedModules.length === 0 && (
                <MenuItem value="" disabled>
                  No modules in selected {isWaterfall ? 'milestone' : 'sprint'}
                </MenuItem>
              )}
            </Select>
          </FormControl>
        </Box>

        {Boolean(targetProjectId) && !hierarchy.isLoading && containers.length === 0 && (
          <Alert severity="warning">
            No {isWaterfall ? 'milestones' : 'sprints'} exist in this project. Create a{' '}
            {isWaterfall ? 'milestone' : 'sprint'} and module under Projects first.
          </Alert>
        )}

        {Boolean(activeContainerId) && !hierarchy.isLoading && scopedModules.length === 0 && (
          <Alert severity="warning">
            No modules exist in the selected {isWaterfall ? 'milestone' : 'sprint'}. Add a module under Projects first.
          </Alert>
        )}

        <TextField
          label="Title *"
          fullWidth
          size="small"
          value={form.title}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
        />

        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
          <FormControl size="small" fullWidth>
            <InputLabel>Priority</InputLabel>
            <Select
              label="Priority"
              value={form.priority_id}
              onChange={(e) => setForm((f) => ({ ...f, priority_id: e.target.value as string }))}
            >
              {priorityOptions.map((p) => (
                <MenuItem key={p.id} value={p.id}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    {p.color_hex && (
                      <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: p.color_hex }} />
                    )}
                    <span>{p.display_name}</span>
                  </Box>
                </MenuItem>
              ))}
              {priorityOptions.length === 0 && (
                <MenuItem value="" disabled>
                  No priority options available
                </MenuItem>
              )}
            </Select>
          </FormControl>

          <FormControl size="small" fullWidth>
            <InputLabel>Test Type</InputLabel>
            <Select
              label="Test Type"
              value={form.execution_type_id}
              onChange={(e) => setForm((f) => ({ ...f, execution_type_id: e.target.value as string }))}
            >
              {executionTypeOptions.map((t) => (
                <MenuItem key={t.id} value={t.id}>
                  {t.display_name}
                </MenuItem>
              ))}
              {executionTypeOptions.length === 0 && (
                <MenuItem value="" disabled>
                  No test type options available
                </MenuItem>
              )}
            </Select>
          </FormControl>
        </Box>

        <TextField
          label="Overall Expected Result"
          fullWidth
          size="small"
          value={form.expected_results}
          onChange={(e) => setForm((f) => ({ ...f, expected_results: e.target.value }))}
          placeholder="E.g., User successfully completes checkout"
        />

        {/* TEST STEPS SECTION */}
        <Box
          sx={{
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: 2,
            p: 2,
            bgcolor: 'action.hover',
          }}
        >
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography sx={{ fontWeight: 700, fontSize: 14 }}>
                Test Steps
              </Typography>
              <Chip
                label={`${steps.filter((s) => s.action.trim()).length} steps`}
                size="small"
                color="primary"
                variant="outlined"
                sx={{ height: 20, fontSize: 11 }}
              />
            </Box>
            <Button
              size="small"
              variant="outlined"
              startIcon={<AddIcon sx={{ fontSize: 16 }} />}
              onClick={handleAddStep}
              sx={{ fontSize: 12, py: 0.4 }}
            >
              Add Step
            </Button>
          </Box>

          <Box sx={{ display: 'grid', gap: 2 }}>
            {steps.map((step, idx) => (
              <Box
                key={idx}
                sx={{
                  p: 1.75,
                  borderRadius: 1.5,
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'background.paper',
                  display: 'grid',
                  gap: 1.5,
                }}
              >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Chip
                    label={`Step ${idx + 1}`}
                    size="small"
                    sx={{ fontWeight: 700, fontSize: 11, height: 22 }}
                  />
                  {steps.length > 1 && (
                    <IconButton
                      size="small"
                      color="error"
                      onClick={() => handleRemoveStep(idx)}
                      title="Remove Step"
                    >
                      <DeleteOutlinedIcon fontSize="small" />
                    </IconButton>
                  )}
                </Box>

                <TextField
                  label="Step Action / Instruction *"
                  size="small"
                  fullWidth
                  required
                  placeholder={`E.g., Click 'Submit' button on payment form`}
                  value={step.action}
                  onChange={(e) => handleStepChange(idx, 'action', e.target.value)}
                />

                <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
                  <TextField
                    label="Expected Outcome"
                    size="small"
                    fullWidth
                    placeholder={`E.g., Success confirmation modal appears`}
                    value={step.expected_result}
                    onChange={(e) => handleStepChange(idx, 'expected_result', e.target.value)}
                  />
                  <TextField
                    label="Test Data (Optional)"
                    size="small"
                    fullWidth
                    placeholder={`E.g., Card: 4242... CVC: 123`}
                    value={step.test_data}
                    onChange={(e) => handleStepChange(idx, 'test_data', e.target.value)}
                  />
                </Box>
              </Box>
            ))}
          </Box>
        </Box>

        <ModalActions
          onCancel={handleClose}
          submitLabel="Create Test Case"
          loading={submitting || mutation.isPending}
        />
      </Box>
    </Modal>
  );
}
