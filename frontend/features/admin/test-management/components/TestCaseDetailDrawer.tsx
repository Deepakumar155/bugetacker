'use client';

import { useState, useEffect, useMemo } from 'react';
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
import Alert from '@mui/material/Alert';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import Tooltip from '@mui/material/Tooltip';
import CloseIcon from '@mui/icons-material/Close';
import AddIcon from '@mui/icons-material/Add';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import Button from '@/components/ui/Button/Button';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { getInitials } from '@/lib/utils';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import { useTestSteps } from '../hooks/useTestSteps';
import { useTestCaseWorkflow, useValidTestCaseTransitions } from '../hooks/useTestCases';
import { useUpdateTestCase, useTransitionTestCase } from '../hooks/useTestMutations';
import { useProjectHierarchy, isWaterfallMethodology } from '../hooks/useProjectHierarchy';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import { addTestStep } from '@/api/test-management.api';
import { queryKeys } from '@/lib/query-keys';
import type { TestCase } from '../types/test-management.types';
import type { Project } from '@/features/admin/projects/types/projects.types';

interface Props {
  testCase: TestCase | null;
  projects?: Project[];
  open: boolean;
  onClose: () => void;
  onUpdated?: (updated: TestCase) => void;
}

function TabPanel({ children, value, index }: { children: React.ReactNode; value: number; index: number }) {
  return value === index ? <Box sx={{ pt: 2 }}>{children}</Box> : null;
}

export default function TestCaseDetailDrawer({ testCase, projects = [], open, onClose, onUpdated }: Props) {
  const { canAny } = useTenantPermissions();
  const canUpdateCase = canAny(PERMISSIONS.testCasesUpdate);

  const [tab, setTab] = useState(0);
  const [newStep, setNewStep] = useState({ instruction: '', test_data: '', expected_outcome: '' });
  const [editingScope, setEditingScope] = useState(false);
  const [scopeSprintId, setScopeSprintId] = useState('');
  const [scopeMilestoneId, setScopeMilestoneId] = useState('');
  const [scopeModuleId, setScopeModuleId] = useState('');
  const [scopeError, setScopeError] = useState('');
  const [localCase, setLocalCase] = useState<TestCase | null>(null);

  const toast = useToast();
  const qc = useQueryClient();

  const currentCase = localCase && localCase.id === testCase?.id ? localCase : testCase;
  const matchedProj = projects.find((p) => p.id === currentCase?.project_id);
  const isWaterfall =
    isWaterfallMethodology(matchedProj?.methodology_name) ||
    Boolean(currentCase?.milestone_id && !currentCase?.sprint_id);

  useEffect(() => {
    setEditingScope(false);
    setScopeError('');
    setLocalCase(null);
  }, [testCase?.id, open]);

  const hierarchy = useProjectHierarchy(currentCase?.project_id || undefined, {
    enabled: open && editingScope && Boolean(currentCase?.project_id),
  });

  const scopedModules = useMemo(() => {
    if (isWaterfall) {
      return scopeMilestoneId
        ? hierarchy.modules.filter((m) => m.milestone_id === scopeMilestoneId)
        : [];
    }
    return scopeSprintId
      ? hierarchy.modules.filter((m) => m.sprint_id === scopeSprintId)
      : [];
  }, [isWaterfall, scopeMilestoneId, scopeSprintId, hierarchy.modules]);

  const startEditingScope = () => {
    setScopeSprintId(currentCase?.sprint_id || '');
    setScopeMilestoneId(currentCase?.milestone_id || '');
    setScopeModuleId(currentCase?.project_module_id || '');
    setScopeError('');
    setEditingScope(true);
  };

  const updateCaseMutation = useUpdateTestCase();
  const transitionMutation = useTransitionTestCase();

  const { data: workflow } = useTestCaseWorkflow(open ? currentCase?.workflow_id : null);
  const { data: validTransitions = [], isLoading: loadingTransitions } =
    useValidTestCaseTransitions(
      open ? currentCase?.workflow_id : null,
      open ? currentCase?.current_state_id : null,
    );

  const sortedStates = useMemo(
    () => [...(workflow?.states ?? [])].sort((a, b) => a.sort_order - b.sort_order),
    [workflow?.states],
  );
  const currentStateIndex = sortedStates.findIndex((s) => s.id === currentCase?.current_state_id);
  const isCaseDeprecated = Boolean(
    currentCase?.state_category === 'CLOSED' ||
      (currentCase?.state_name || '').trim().toLowerCase() === 'deprecated',
  );
  const isCaseApproved = currentCase?.state_category === 'RESOLVED';
  const isCaseLocked = Boolean(isCaseDeprecated || isCaseApproved);

  const handleTransition = async (transitionId: string, label: string) => {
    if (!currentCase) return;
    try {
      const res = await transitionMutation.mutateAsync({
        id: currentCase.id,
        transition_id: transitionId,
      });
      const updated = res as unknown as TestCase;
      if (updated?.id) {
        setLocalCase(updated);
        onUpdated?.(updated);
      }
      toast.success(`Moved to "${updated?.state_name || label}"`);
    } catch (e) {
      toast.error(getErrorMessage(e));
    }
  };

  const handleSaveScope = async () => {
    if (!currentCase) return;
    const containers = isWaterfall ? hierarchy.milestones : hierarchy.sprints;
    const chosenContainerId = isWaterfall ? scopeMilestoneId : scopeSprintId;
    if (containers.length > 0 && !chosenContainerId) {
      setScopeError(`Select a ${isWaterfall ? 'milestone' : 'sprint'}`);
      return;
    }
    if (scopedModules.length > 0 && !scopeModuleId) {
      setScopeError('Select a module');
      return;
    }

    setScopeError('');
    try {
      const res = await updateCaseMutation.mutateAsync({
        id: currentCase.id,
        body: {
          sprint_id: isWaterfall ? null : scopeSprintId || null,
          milestone_id: isWaterfall ? scopeMilestoneId || null : null,
          project_module_id: scopeModuleId || null,
        },
      });
      const updated = res as unknown as TestCase;
      setLocalCase(updated);
      onUpdated?.(updated);
      setEditingScope(false);
      toast.success('Test case scope updated');
    } catch (e) {
      setScopeError(getErrorMessage(e));
    }
  };

  const { data: steps = [], isLoading: loadingSteps } = useTestSteps(open ? (currentCase?.id ?? null) : null);

  const addStep = useMutation({
    mutationFn: (body: Record<string, unknown>) => addTestStep(currentCase!.id, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.testCases.steps(currentCase!.id) });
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
      slotProps={{ paper: { sx: { width: { xs: '100%', sm: 620 }, bgcolor: 'background.default' } } }}
    >
      <Box sx={{ px: 3, py: 2.5, display: 'flex', alignItems: 'flex-start', gap: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Box sx={{ flex: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.75, flexWrap: 'wrap' }}>
            {currentCase?.case_key && (
              <Chip
                label={currentCase.case_key}
                size="small"
                color="primary"
                sx={{ height: 22, fontSize: 11, fontWeight: 700 }}
              />
            )}
            <Chip
              label={currentCase?.state_name || 'Draft'}
              size="small"
              variant="outlined"
              sx={{
                height: 22,
                fontSize: 11,
                fontWeight: 600,
                borderColor: currentCase?.state_color || 'divider',
                color: currentCase?.state_color || 'text.primary',
              }}
            />
            <Chip
              label={currentCase?.priority_name || currentCase?.priority || 'Medium'}
              size="small"
              sx={{ height: 22, fontSize: 11, textTransform: 'capitalize' }}
            />
            <Chip
              label={currentCase?.execution_type_name || currentCase?.test_type || 'MANUAL'}
              size="small"
              variant="outlined"
              sx={{ height: 22, fontSize: 11 }}
            />
          </Box>
          <Typography sx={{ fontWeight: 600, fontSize: 17, lineHeight: 1.3 }}>{currentCase?.title ?? '—'}</Typography>
        </Box>
        <IconButton onClick={onClose} size="small"><CloseIcon fontSize="small" /></IconButton>
      </Box>

      <Box sx={{ px: 3, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ minHeight: 44 }}>
          <Tab label="Details" sx={{ fontSize: 13, minHeight: 44 }} />
          <Tab label={`Steps (${(steps as unknown[]).length})`} sx={{ fontSize: 13, minHeight: 44 }} />
        </Tabs>
      </Box>

      <Box sx={{ flex: 1, overflowY: 'auto', px: 3, py: 2 }}>
        <TabPanel value={tab} index={0}>
          <Box sx={{ display: 'grid', gap: 2.5 }}>
            {/* Workflow Lifecycle Stepper & Transitions */}
            <Box
              sx={{
                p: 2,
                borderRadius: 2,
                bgcolor: 'background.paper',
                border: '1px solid',
                borderColor: 'divider',
                display: 'grid',
                gap: 1.5,
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
                <Typography sx={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5, color: 'text.secondary' }}>
                  {workflow?.name || currentCase?.workflow_name || 'Standard Test Case Workflow'}
                </Typography>
                <Chip
                  size="small"
                  label={currentCase?.state_name || 'Draft'}
                  sx={{
                    height: 22,
                    fontSize: 11,
                    fontWeight: 600,
                    bgcolor: currentCase?.state_color ? `${currentCase.state_color}22` : 'action.selected',
                    color: currentCase?.state_color || 'text.primary',
                    border: '1px solid',
                    borderColor: currentCase?.state_color || 'divider',
                  }}
                />
              </Box>

              {sortedStates.length > 0 && (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                  {sortedStates.map((st, idx) => {
                    const isCurrent = st.id === currentCase?.current_state_id;
                    const isPast = currentStateIndex >= 0 && idx < currentStateIndex;
                    return (
                      <Box key={st.id} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                        <Box
                          sx={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 0.5,
                            px: 1.1,
                            py: 0.4,
                            borderRadius: 1.5,
                            fontSize: 11.5,
                            fontWeight: isCurrent ? 700 : 500,
                            border: '1px solid',
                            borderColor: isCurrent ? st.color_hex : 'divider',
                            bgcolor: isCurrent ? `${st.color_hex}22` : isPast ? 'action.hover' : 'transparent',
                            color: isCurrent ? 'text.primary' : 'text.secondary',
                          }}
                        >
                          {isPast ? (
                            <CheckCircleOutlinedIcon sx={{ fontSize: 13, color: 'success.main' }} />
                          ) : (
                            <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: st.color_hex }} />
                          )}
                          <span>{st.name}</span>
                        </Box>
                        {idx < sortedStates.length - 1 && (
                          <ArrowForwardIcon sx={{ fontSize: 13, color: 'text.disabled' }} />
                        )}
                      </Box>
                    );
                  })}
                </Box>
              )}

              {canUpdateCase && (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', pt: 0.25 }}>
                  {loadingTransitions ? (
                    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                      Loading workflow actions...
                    </Typography>
                  ) : validTransitions.length > 0 ? (
                    validTransitions.map((t) => {
                      const isRoleRestricted = t.is_allowed === false;
                      return (
                        <Tooltip
                          key={t.id}
                          title={
                            isRoleRestricted
                              ? `Restricted to role(s): ${t.allowed_roles?.join(', ') || 'Authorized roles'}`
                              : ''
                          }
                        >
                          <span>
                            <Button
                              size="small"
                              variant="outlined"
                              startIcon={
                                isRoleRestricted ? (
                                  <LockOutlinedIcon sx={{ fontSize: 14 }} />
                                ) : (
                                  <ArrowForwardIcon sx={{ fontSize: 14 }} />
                                )
                              }
                              disabled={transitionMutation.isPending || isRoleRestricted}
                              loading={transitionMutation.isPending}
                              onClick={() => handleTransition(t.id, t.name)}
                              sx={{ py: 0.5, px: 1.4, fontSize: 12 }}
                            >
                              {t.name}
                            </Button>
                          </span>
                        </Tooltip>
                      );
                    })
                  ) : (
                    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                      No further transitions from this state.
                    </Typography>
                  )}
                </Box>
              )}
            </Box>

            {isCaseLocked && (
              <Alert severity="info">
                {isCaseDeprecated
                  ? 'This test case is Deprecated (read-only and excluded from Test Runs). Click Reactivate to move back to Draft.'
                  : 'This test case is Approved and locked for test integrity. Deprecate and Reactivate to revise.'}
              </Alert>
            )}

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
                  {currentCase?.case_key || currentCase?.id?.slice(0, 8) || '—'}
                </Typography>
              </Box>

              <Box>
                <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', fontWeight: 600 }}>
                  Workflow State
                </Typography>
                <Typography
                  sx={{
                    fontSize: 13.5,
                    fontWeight: 600,
                    color: currentCase?.state_color || 'success.main',
                  }}
                >
                  {currentCase?.state_name || (currentCase?.is_active !== false ? 'Active' : 'Inactive')}
                </Typography>
              </Box>

              <Box>
                <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', fontWeight: 600 }}>
                  Project
                </Typography>
                <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>
                  {currentCase?.project_name || matchedProj?.name || '—'}
                </Typography>
              </Box>

              <Box>
                <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', fontWeight: 600 }}>
                  Priority
                </Typography>
                <Typography sx={{ fontSize: 13.5, fontWeight: 500, textTransform: 'capitalize' }}>
                  {currentCase?.priority_name || currentCase?.priority || 'Medium'}
                </Typography>
              </Box>

              <Box>
                <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', fontWeight: 600 }}>
                  {isWaterfall ? 'Milestone' : 'Sprint'}
                </Typography>
                <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>
                  {(isWaterfall ? currentCase?.milestone_name : currentCase?.sprint_name) || 'Unassigned'}
                </Typography>
              </Box>

              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
                <Box>
                  <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', fontWeight: 600 }}>
                    Module
                  </Typography>
                  <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>
                    {currentCase?.module_name || 'Unassigned'}
                  </Typography>
                </Box>
                {canUpdateCase && currentCase?.project_id && !editingScope && !isCaseLocked && (
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<EditOutlinedIcon sx={{ fontSize: 14 }} />}
                    onClick={startEditingScope}
                    sx={{ fontSize: 11, py: 0.25, px: 1, minHeight: 26, textTransform: 'none' }}
                  >
                    Edit Scope
                  </Button>
                )}
              </Box>

              {editingScope && (
                <Box sx={{ gridColumn: 'span 2', p: 1.5, borderRadius: 1.5, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', display: 'grid', gap: 1.5 }}>
                  {scopeError && <Alert severity="error">{scopeError}</Alert>}
                  <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: '1fr 1fr' }}>
                    <FormControl size="small" fullWidth>
                      <InputLabel>{isWaterfall ? 'Milestone' : 'Sprint'}</InputLabel>
                      <Select
                        label={isWaterfall ? 'Milestone' : 'Sprint'}
                        value={isWaterfall ? scopeMilestoneId : scopeSprintId}
                        onChange={(e) => {
                          const val = e.target.value as string;
                          if (isWaterfall) {
                            setScopeMilestoneId(val);
                            setScopeSprintId('');
                          } else {
                            setScopeSprintId(val);
                            setScopeMilestoneId('');
                          }
                          setScopeModuleId('');
                        }}
                      >
                        {(isWaterfall ? hierarchy.milestones : hierarchy.sprints).map((c) => (
                          <MenuItem key={c.id} value={c.id}>
                            {isWaterfall
                              ? (c as typeof hierarchy.milestones[number]).milestone_name
                              : (c as typeof hierarchy.sprints[number]).sprint_name}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>

                    <FormControl size="small" fullWidth disabled={!(isWaterfall ? scopeMilestoneId : scopeSprintId)}>
                      <InputLabel>Module</InputLabel>
                      <Select
                        label="Module"
                        value={scopeModuleId}
                        onChange={(e) => setScopeModuleId(e.target.value as string)}
                      >
                        {scopedModules.map((m) => (
                          <MenuItem key={m.id} value={m.id}>
                            {m.module_name}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
                    <Button
                      size="small"
                      variant="outlined"
                      color="inherit"
                      onClick={() => setEditingScope(false)}
                      sx={{ fontSize: 12, textTransform: 'none' }}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="small"
                      disabled={updateCaseMutation.isPending}
                      onClick={handleSaveScope}
                      sx={{ fontSize: 12, textTransform: 'none' }}
                    >
                      {updateCaseMutation.isPending ? 'Saving...' : 'Save Scope'}
                    </Button>
                  </Box>
                </Box>
              )}

              <Box>
                <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', fontWeight: 600 }}>
                  Execution Type
                </Typography>
                <Typography sx={{ fontSize: 13.5, fontWeight: 500 }}>
                  {currentCase?.execution_type_name || currentCase?.test_type || 'Manual'}
                </Typography>
              </Box>

              <Box>
                <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', fontWeight: 600 }}>
                  Estimated Duration
                </Typography>
                <Typography sx={{ fontSize: 13.5, fontWeight: 500 }}>
                  {Math.round((currentCase?.estimated_duration_sec ?? 300) / 60)} min ({currentCase?.estimated_duration_sec ?? 300}s)
                </Typography>
              </Box>

              <Box sx={{ gridColumn: 'span 2' }}>
                <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', fontWeight: 600 }}>
                  Created Date
                </Typography>
                <Typography sx={{ fontSize: 13.5, fontWeight: 500 }}>
                  {currentCase?.created_at ? new Date(currentCase.created_at).toLocaleDateString() : '—'}
                </Typography>
              </Box>

              <Box sx={{ gridColumn: 'span 2', display: 'flex', alignItems: 'center', gap: 1.5, pt: 1, borderTop: '1px solid', borderColor: 'divider' }}>
                <Avatar sx={{ width: 28, height: 28, fontSize: 11, bgcolor: 'primary.main' }}>
                  {getInitials(currentCase?.created_by_name || 'Admin')}
                </Avatar>
                <Box>
                  <Typography sx={{ fontSize: 11, color: 'text.secondary', textTransform: 'uppercase', fontWeight: 600 }}>
                    Created By (Author)
                  </Typography>
                  <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>
                    {currentCase?.created_by_name || 'Admin'}
                  </Typography>
                </Box>
              </Box>
            </Box>

            {/* Description */}
            <Box>
              <Typography sx={{ fontWeight: 600, fontSize: 13, mb: 0.75 }}>Description</Typography>
              {currentCase?.description ? (
                <Typography sx={{ fontSize: 14, color: 'text.secondary', whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
                  {currentCase.description}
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
              {currentCase?.expected_results ? (
                <Box sx={{ p: 1.5, bgcolor: 'action.hover', borderRadius: 1.5, borderLeft: '3px solid', borderColor: 'primary.main' }}>
                  <Typography sx={{ fontSize: 14, color: 'text.primary', whiteSpace: 'pre-wrap' }}>
                    {currentCase.expected_results}
                  </Typography>
                </Box>
              ) : (
                <Typography sx={{ fontSize: 13, color: 'text.secondary', fontStyle: 'italic' }}>
                  Refer to individual test steps in the Steps tab for assertion criteria.
                </Typography>
              )}
            </Box>

            {/* Preconditions if present */}
            {currentCase?.preconditions && (
              <>
                <Divider />
                <Box>
                  <Typography sx={{ fontWeight: 600, fontSize: 13, mb: 0.75 }}>Preconditions</Typography>
                  <Typography sx={{ fontSize: 14, color: 'text.secondary', whiteSpace: 'pre-wrap' }}>
                    {currentCase.preconditions}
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
                  {(steps as unknown[]).length} step(s) configured for this test case.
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
              {(steps as Record<string, unknown>[]).map((step, i) => {
                const instruction = String(step.action || step.instruction || '—');
                const outcome = step.expected_result || step.expected_outcome;
                const stepNum = step.step_number || (i + 1);
                return (
                  <Box key={String(step.id || i)} sx={{ p: 2, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
                    <Typography sx={{ fontSize: 11, fontWeight: 600, color: 'text.secondary', mb: 0.5 }}>STEP {String(stepNum)}</Typography>
                    <Typography sx={{ fontSize: 14, mb: 0.5 }}>{instruction}</Typography>
                    {Boolean(step.test_data) && <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>Data: {String(step.test_data)}</Typography>}
                    {Boolean(outcome) && <Typography sx={{ fontSize: 12, color: 'success.main' }}>Expected: {String(outcome)}</Typography>}
                  </Box>
                );
              })}

              {/* Add step form */}
              {canUpdateCase && !isCaseLocked && (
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
                      step_number: (steps as unknown[]).length + 1,
                    })}
                  >
                    Add Step
                  </Button>
                </Box>
              )}
            </Box>
          )}
        </TabPanel>
      </Box>
    </Drawer>
  );
}
