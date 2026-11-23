'use client';

import { useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import CircularProgress from '@mui/material/CircularProgress';
import TextField from '@mui/material/TextField';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Avatar from '@mui/material/Avatar';
import CloseIcon from '@mui/icons-material/Close';
import AddIcon from '@mui/icons-material/Add';
import Button from '@/components/ui/Button/Button';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { getInitials } from '@/lib/utils';
import { useTestSteps } from '../hooks/useTestSteps';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import { addTestStep } from '@/api/test-management.api';
import { queryKeys } from '@/lib/query-keys';
import type { TestCase, TestStep } from '../types/test-management.types';

interface Props {
  testCase: TestCase | null;
  open: boolean;
  onClose: () => void;
}

function TabPanel({ children, value, index }: { children: React.ReactNode; value: number; index: number }) {
  return value === index ? <Box sx={{ pt: 2 }}>{children}</Box> : null;
}

export default function TestCaseDetailDrawer({ testCase, open, onClose }: Props) {
  const [tab, setTab] = useState(0);
  const [newStep, setNewStep] = useState({ instruction: '', test_data: '', expected_outcome: '' });
  const toast = useToast();
  const qc = useQueryClient();

  const { data: steps = [], isLoading: loadingSteps } = useTestSteps(testCase?.id ?? null);

  const addStep = useMutation({
    mutationFn: (body: Record<string, unknown>) => addTestStep(testCase!.id, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.testCases.steps(testCase!.id) });
      setNewStep({ instruction: '', test_data: '', expected_outcome: '' });
      toast.success('Step added');
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      slotProps={{ paper: { sx: { width: { xs: '100%', sm: 600 }, bgcolor: 'background.default' } } }}
    >
      <Box sx={{ px: 3, py: 2.5, display: 'flex', alignItems: 'flex-start', gap: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Box sx={{ flex: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.75, flexWrap: 'wrap' }}>
            {testCase?.case_key && (
              <Chip
                label={testCase.case_key}
                size="small"
                color="primary"
                sx={{ height: 22, fontSize: 11, fontWeight: 700 }}
              />
            )}
            <Chip
              label={testCase?.priority || 'Medium'}
              size="small"
              sx={{ height: 22, fontSize: 11, textTransform: 'capitalize' }}
            />
            <Chip
              label={testCase?.test_type || 'MANUAL'}
              size="small"
              variant="outlined"
              sx={{ height: 22, fontSize: 11 }}
            />
          </Box>
          <Typography sx={{ fontWeight: 600, fontSize: 17, lineHeight: 1.3 }}>{testCase?.title ?? '—'}</Typography>
        </Box>
        <IconButton onClick={onClose} size="small"><CloseIcon fontSize="small" /></IconButton>
      </Box>

      <Box sx={{ px: 3, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ minHeight: 44 }}>
          <Tab label="Details" sx={{ fontSize: 13, minHeight: 44 }} />
          <Tab label={`Steps (${(steps as any[]).length})`} sx={{ fontSize: 13, minHeight: 44 }} />
        </Tabs>
      </Box>

      <Box sx={{ flex: 1, overflowY: 'auto', px: 3, py: 2 }}>
        <TabPanel value={tab} index={0}>
          <Box sx={{ display: 'grid', gap: 2.5 }}>
            {/* Metadata Summary Grid */}
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: 1.5,
                p: 2,
                borderRadius: 2,
                bgcolor: 'action.hover',
                border: '1px solid',
                borderColor: 'divider',
              }}
            >
              <Box>
                <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', fontWeight: 600 }}>
                  Case ID
                </Typography>
                <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>
                  {testCase?.case_key || testCase?.id?.slice(0, 8) || '—'}
                </Typography>
              </Box>

              <Box>
                <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', fontWeight: 600 }}>
                  Status
                </Typography>
                <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: 'success.main' }}>
                  {testCase?.is_active !== false ? 'Active' : 'Inactive'}
                </Typography>
              </Box>

              <Box>
                <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', fontWeight: 600 }}>
                  Execution Type
                </Typography>
                <Typography sx={{ fontSize: 13.5, fontWeight: 500 }}>
                  {testCase?.test_type || 'Manual'}
                </Typography>
              </Box>

              <Box>
                <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', fontWeight: 600 }}>
                  Priority
                </Typography>
                <Typography sx={{ fontSize: 13.5, fontWeight: 500, textTransform: 'capitalize' }}>
                  {testCase?.priority || 'Medium'}
                </Typography>
              </Box>

              <Box>
                <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', fontWeight: 600 }}>
                  Estimated Duration
                </Typography>
                <Typography sx={{ fontSize: 13.5, fontWeight: 500 }}>
                  {Math.round((testCase?.estimated_duration_sec ?? 300) / 60)} min ({testCase?.estimated_duration_sec ?? 300}s)
                </Typography>
              </Box>

              <Box>
                <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', fontWeight: 600 }}>
                  Created Date
                </Typography>
                <Typography sx={{ fontSize: 13.5, fontWeight: 500 }}>
                  {testCase?.created_at ? new Date(testCase.created_at).toLocaleDateString() : '—'}
                </Typography>
              </Box>

              <Box sx={{ gridColumn: 'span 2', display: 'flex', alignItems: 'center', gap: 1.5, pt: 1, borderTop: '1px solid', borderColor: 'divider' }}>
                <Avatar sx={{ width: 28, height: 28, fontSize: 11, bgcolor: 'primary.main' }}>
                  {getInitials(testCase?.created_by_name || 'Admin')}
                </Avatar>
                <Box>
                  <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', fontWeight: 600 }}>
                    Created By (Author)
                  </Typography>
                  <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>
                    {testCase?.created_by_name || 'Admin'}
                  </Typography>
                </Box>
              </Box>
            </Box>

            {/* Description */}
            <Box>
              <Typography sx={{ fontWeight: 600, fontSize: 13, mb: 0.75 }}>Description</Typography>
              {testCase?.description ? (
                <Typography sx={{ fontSize: 14, color: 'text.secondary', whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
                  {testCase.description}
                </Typography>
              ) : (
                <Typography sx={{ fontSize: 13, color: 'text.secondary', fontStyle: 'italic' }}>
                  No description provided for this test case.
                </Typography>
              )}
            </Box>

            <Divider />

            {/* Overall Expected Results */}
            <Box>
              <Typography sx={{ fontWeight: 600, fontSize: 13, mb: 0.75 }}>Overall Expected Results</Typography>
              {testCase?.expected_results ? (
                <Box sx={{ p: 1.5, bgcolor: 'action.hover', borderRadius: 1.5, borderLeft: '3px solid', borderColor: 'primary.main' }}>
                  <Typography sx={{ fontSize: 14, color: 'text.primary', whiteSpace: 'pre-wrap' }}>
                    {testCase.expected_results}
                  </Typography>
                </Box>
              ) : (
                <Typography sx={{ fontSize: 13, color: 'text.secondary', fontStyle: 'italic' }}>
                  Refer to individual test steps in the Steps tab for assertion criteria.
                </Typography>
              )}
            </Box>

            {/* Preconditions if present */}
            {testCase?.preconditions && (
              <>
                <Divider />
                <Box>
                  <Typography sx={{ fontWeight: 600, fontSize: 13, mb: 0.75 }}>Preconditions</Typography>
                  <Typography sx={{ fontSize: 14, color: 'text.secondary', whiteSpace: 'pre-wrap' }}>
                    {testCase.preconditions}
                  </Typography>
                </Box>
              </>
            )}

            <Divider />

            {/* Steps Quick Summary Card */}
            <Box
              sx={{
                p: 2,
                borderRadius: 2,
                bgcolor: 'action.hover',
                border: '1px solid',
                borderColor: 'divider',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Box>
                <Typography sx={{ fontWeight: 600, fontSize: 13 }}>
                  Test Execution Steps
                </Typography>
                <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                  {(steps as any[]).length} step(s) configured for this test case.
                </Typography>
              </Box>
              <Button size="small" variant="outlined" onClick={() => setTab(1)} sx={{ fontSize: 12 }}>
                View Steps →
              </Button>
            </Box>
          </Box>
        </TabPanel>

        <TabPanel value={tab} index={1}>
          {loadingSteps ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}><CircularProgress size={20} /></Box>
          ) : (
            <Box sx={{ display: 'grid', gap: 1.5 }}>
              {(steps as any[]).map((step, i) => {
                const instruction = step.action || step.instruction || '—';
                const outcome = step.expected_result || step.expected_outcome;
                const stepNum = step.step_number || (i + 1);
                return (
                  <Box key={step.id || i} sx={{ p: 2, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
                    <Typography sx={{ fontSize: 11, fontWeight: 600, color: 'text.secondary', mb: 0.5 }}>STEP {stepNum}</Typography>
                    <Typography sx={{ fontSize: 14, mb: 0.5 }}>{instruction}</Typography>
                    {step.test_data && <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Data: {step.test_data}</Typography>}
                    {outcome && <Typography sx={{ fontSize: 12, color: 'success.main' }}>Expected: {outcome}</Typography>}
                  </Box>
                );
              })}

              {/* Add step form */}
              <Box sx={{ mt: 2, p: 2, border: '1px dashed', borderColor: 'divider', borderRadius: 2, display: 'grid', gap: 1.5 }}>
                <Typography sx={{ fontWeight: 600, fontSize: 13 }}>Add Step</Typography>
                <TextField label="Instruction *" size="small" fullWidth value={newStep.instruction} onChange={(e) => setNewStep((s) => ({ ...s, instruction: e.target.value }))} />
                <TextField label="Test Data" size="small" fullWidth value={newStep.test_data} onChange={(e) => setNewStep((s) => ({ ...s, test_data: e.target.value }))} />
                <TextField label="Expected Outcome" size="small" fullWidth value={newStep.expected_outcome} onChange={(e) => setNewStep((s) => ({ ...s, expected_outcome: e.target.value }))} />
                <Button
                  startIcon={<AddIcon />}
                  size="small"
                  disabled={!newStep.instruction.trim() || addStep.isPending}
                  onClick={() => addStep.mutate({
                    action: newStep.instruction,
                    instruction: newStep.instruction,
                    test_data: newStep.test_data || undefined,
                    expected_result: newStep.expected_outcome || 'Passed as expected',
                    expected_outcome: newStep.expected_outcome || undefined,
                    step_number: (steps as any[]).length + 1
                  })}
                >
                  Add Step
                </Button>
              </Box>
            </Box>
          )}
        </TabPanel>
      </Box>
    </Drawer>
  );
}
