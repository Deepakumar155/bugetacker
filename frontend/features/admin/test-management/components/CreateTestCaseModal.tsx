'use client';

import { useState, useEffect } from 'react';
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
import Divider from '@mui/material/Divider';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import Modal from '@/components/ui/Modal/Modal';
import ModalActions from '@/components/ui/Modal/ModalActions';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { useCreateTestCase } from '../hooks/useTestMutations';
import { useTestSuites } from '../hooks/useTestSuites';
import type { TestSuite } from '../types/test-management.types';
import { addTestStep } from '@/api/test-management.api';

const PRIORITIES = ['critical', 'high', 'medium', 'low'];
const TYPES = ['MANUAL', 'AUTOMATED'];

interface StepInput {
  action: string;
  expected_result: string;
  test_data: string;
}

interface Props {
  suiteId?: string | null;
  projectId?: string;
  open: boolean;
  onClose: () => void;
}

export default function CreateTestCaseModal({ suiteId, projectId, open, onClose }: Props) {
  const toast = useToast();
  const mutation = useCreateTestCase();
  const { data: suitesData } = useTestSuites(projectId ? { project_id: projectId } : undefined);
  const suites = ((suitesData as any)?.items ?? []) as TestSuite[];

  const [targetSuiteId, setTargetSuiteId] = useState<string>(suiteId || '');

  useEffect(() => {
    if (suiteId) {
      setTargetSuiteId(suiteId);
    } else if (suites.length > 0 && !targetSuiteId) {
      setTargetSuiteId(suites[0].id);
    }
  }, [suiteId, suites, targetSuiteId]);

  const [form, setForm] = useState({
    title: '',
    description: '',
    expected_results: '',
    priority: 'medium',
    test_type: 'MANUAL',
  });

  const [steps, setSteps] = useState<StepInput[]>([
    { action: '', expected_result: '', test_data: '' },
  ]);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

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
      prev.map((s, i) => (i === index ? { ...s, [field]: value } : s))
    );
  };

  const handleClose = () => {
    setForm({
      title: '',
      description: '',
      expected_results: '',
      priority: 'medium',
      test_type: 'MANUAL',
    });
    setSteps([{ action: '', expected_result: '', test_data: '' }]);
    setError('');
    mutation.reset();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
      const finalSuiteId = targetSuiteId || suiteId || (suites.length > 0 ? suites[0].id : undefined);
      await mutation.mutateAsync({
        title: form.title.trim(),
        suite_id: finalSuiteId,
        test_suite_id: finalSuiteId,
        project_id: projectId || undefined,
        description: form.description || undefined,
        expected_results: form.expected_results || undefined,
        priority: form.priority,
        test_type: form.test_type,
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

  return (
    <Modal open={open} onClose={handleClose} title="Create Test Case" width={680}>
      <Box component="form" noValidate onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2.5 }}>
        {(error || mutation.isError) && (
          <Alert severity="error">{error || getErrorMessage(mutation.error)}</Alert>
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
            <InputLabel>Test Suite</InputLabel>
            <Select
              label="Test Suite"
              value={targetSuiteId}
              onChange={(e) => setTargetSuiteId(e.target.value)}
            >
              {suites.map((s) => (
                <MenuItem key={s.id} value={s.id}>
                  {s.name}
                </MenuItem>
              ))}
              {suites.length === 0 && (
                <MenuItem value="">
                  <em>Default Project Suite</em>
                </MenuItem>
              )}
            </Select>
          </FormControl>

          <FormControl size="small" fullWidth>
            <InputLabel>Priority</InputLabel>
            <Select
              label="Priority"
              value={form.priority}
              onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
            >
              {PRIORITIES.map((p) => (
                <MenuItem key={p} value={p}>
                  {p.charAt(0).toUpperCase() + p.slice(1)}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>

        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
          <FormControl size="small" fullWidth>
            <InputLabel>Test Type</InputLabel>
            <Select
              label="Test Type"
              value={form.test_type}
              onChange={(e) => setForm((f) => ({ ...f, test_type: e.target.value }))}
            >
              {TYPES.map((t) => (
                <MenuItem key={t} value={t}>
                  {t}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <TextField
            label="Overall Expected Result"
            fullWidth
            size="small"
            value={form.expected_results}
            onChange={(e) => setForm((f) => ({ ...f, expected_results: e.target.value }))}
            placeholder="E.g., User successfully completes checkout"
          />
        </Box>

        {/* TEST STEPS SECTION (Replaces Preconditions) */}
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
