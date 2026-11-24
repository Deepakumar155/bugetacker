'use client';

import { useState, useMemo } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import LinearProgress from '@mui/material/LinearProgress';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import TextField from '@mui/material/TextField';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Chip from '@mui/material/Chip';
import Avatar from '@mui/material/Avatar';
import Divider from '@mui/material/Divider';
import ChecklistIcon from '@mui/icons-material/Checklist';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import ReplayIcon from '@mui/icons-material/Replay';
import SprintOutlinedIcon from '@mui/icons-material/DirectionsRunOutlined';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import ViewModuleOutlinedIcon from '@mui/icons-material/ViewModuleOutlined';
import Button from '@/components/ui/Button/Button';
import Card from '@/components/ui/Card/Card';
import EmptyState from '@/components/data-display/EmptyState/EmptyState';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { getInitials } from '@/lib/utils';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import { useProjects } from '@/features/admin/projects/hooks/useProjects';
import {
  useTestRun,
  useTestRunCases,
  useExecutionResults,
  useValidRunTransitions,
} from '../hooks/useTestRuns';
import {
  useRecordExecution,
  useTransitionTestRun,
  useUpdateTestRunCases,
} from '../hooks/useRunMutations';
import { useTestCases } from '../hooks/useTestCases';
import { useTestSteps } from '../hooks/useTestSteps';
import { useProjectHierarchy, isWaterfallMethodology } from '../hooks/useProjectHierarchy';
import ExecutionStatusBadge from './ExecutionStatusBadge';
import RunCasePicker from './RunCasePicker';
import CreateIssueModal from '@/features/admin/issues/components/CreateIssueModal';
import type { TestRun, TestRunCaseItem, TestCase, ExecutionResult, TestStep } from '../types/test-management.types';

interface Props {
  testRun: TestRun;
  onBack: () => void;
}

interface UnifiedExecutionRow {
  test_case_id: string;
  case_key?: string | null;
  title: string;
  priority?: string | null;
  sprint_name?: string | null;
  milestone_name?: string | null;
  module_name?: string | null;
  latestResult?: ExecutionResult;
  status: string;
  attemptCount: number;
}

export default function ExecutionConsole({ testRun, onBack }: Props) {
  const toast = useToast();
  const { canAny } = useTenantPermissions();
  const canViewCases = canAny(PERMISSIONS.testCasesView);
  const canExecuteRun = canAny(PERMISSIONS.testRunsExecute);
  const canTransitionRun = canAny([...PERMISSIONS.testRunsExecute, ...PERMISSIONS.testRunsUpdate]);
  const canUpdateRun = canAny([...PERMISSIONS.testRunsUpdate, ...PERMISSIONS.testRunsCreate]);
  const canCreateIssue = canAny(PERMISSIONS.issuesCreate);

  const { data: liveRun } = useTestRun(testRun.id);
  const activeRun = (liveRun as TestRun) ?? testRun;

  const { data: resultsData = [], isLoading: loadingResults } = useExecutionResults(activeRun.id);
  const { data: runCases = [], isLoading: loadingRunCases } = useTestRunCases(activeRun.id);
  const { data: casesData, isLoading: loadingCases } = useTestCases(
    activeRun.project_id ? { project_id: activeRun.project_id, limit: 100 } : { limit: 100 },
    { enabled: canViewCases && !loadingRunCases && runCases.length === 0 },
  );
  const { data: validTransitions = [] } = useValidRunTransitions(
    activeRun.workflow_id,
    activeRun.current_state_id
  );

  const recordMutation = useRecordExecution();
  const transitionMutation = useTransitionTestRun();
  const updateCasesMutation = useUpdateTestRunCases();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [draftManageIds, setDraftManageIds] = useState<string[]>([]);
  const [selectedRow, setSelectedRow] = useState<UnifiedExecutionRow | null>(null);
  const [statusVal, setStatusVal] = useState('PASSED');
  const [actualResult, setActualResult] = useState('');
  const [commentVal, setCommentVal] = useState('');
  const [logBugOpen, setLogBugOpen] = useState(false);
  const [bugDraft, setBugDraft] = useState<{ title: string; steps: string } | null>(null);

  const { data: projectsData } = useProjects(
    { page: 1, limit: 100, search: '', status: 'all' },
    { enabled: manageOpen },
  );
  const activeProject = (projectsData?.items ?? []).find((p) => p.id === activeRun.project_id);
  const isWaterfall = isWaterfallMethodology(activeProject?.methodology_name);
  const hierarchy = useProjectHierarchy(activeRun.project_id || undefined, {
    enabled: manageOpen && Boolean(activeRun.project_id),
  });

  const { data: stepsData = [] } = useTestSteps(dialogOpen && selectedRow ? selectedRow.test_case_id : null);
  const testSteps = (stepsData as TestStep[]) || [];

  const isLoading = loadingResults || loadingRunCases || (runCases.length === 0 && loadingCases);

  const executedCaseIds = useMemo(() => {
    const results = (resultsData as ExecutionResult[]) || [];
    return Array.from(new Set(results.map((r) => r.test_case_id)));
  }, [resultsData]);

  const unifiedRows: UnifiedExecutionRow[] = useMemo(() => {
    const results = (resultsData as ExecutionResult[]) || [];

    const resultMap = new Map<string, { latest: ExecutionResult; count: number }>();
    for (const r of results) {
      const existing = resultMap.get(r.test_case_id);
      const rAttempt = r.attempt_number ?? 1;
      const existingAttempt = existing?.latest.attempt_number ?? 0;
      if (!existing) {
        resultMap.set(r.test_case_id, { latest: r, count: 1 });
      } else {
        resultMap.set(r.test_case_id, {
          latest: rAttempt >= existingAttempt ? r : existing.latest,
          count: existing.count + 1,
        });
      }
    }

    const rows: UnifiedExecutionRow[] = [];
    const seenCaseIds = new Set<string>();

    if (runCases.length > 0) {
      for (const rc of runCases as TestRunCaseItem[]) {
        seenCaseIds.add(rc.test_case_id);
        const entry = resultMap.get(rc.test_case_id);
        rows.push({
          test_case_id: rc.test_case_id,
          case_key: rc.case_key,
          title: rc.title || entry?.latest.test_case_title || rc.test_case_id,
          priority: rc.priority_name,
          sprint_name: rc.sprint_name,
          milestone_name: rc.milestone_name,
          module_name: rc.module_name,
          latestResult: entry?.latest,
          status: entry?.latest.status || 'NOT_RUN',
          attemptCount: entry?.count ?? 0,
        });
      }
    } else {
      const cases = ((casesData?.items ?? []) as TestCase[]) || [];
      for (const tc of cases) {
        seenCaseIds.add(tc.id);
        const entry = resultMap.get(tc.id);
        rows.push({
          test_case_id: tc.id,
          case_key: tc.case_key,
          title: tc.title,
          priority: tc.priority_name || tc.priority,
          sprint_name: tc.sprint_name,
          milestone_name: tc.milestone_name,
          module_name: tc.module_name,
          latestResult: entry?.latest,
          status: entry?.latest.status || 'NOT_RUN',
          attemptCount: entry?.count ?? 0,
        });
      }
    }

    for (const [tcId, entry] of resultMap.entries()) {
      if (!seenCaseIds.has(tcId)) {
        rows.push({
          test_case_id: tcId,
          case_key: entry.latest.test_case_key,
          title: entry.latest.test_case_title || tcId,
          latestResult: entry.latest,
          status: entry.latest.status || 'NOT_RUN',
          attemptCount: entry.count,
        });
      }
    }

    return rows;
  }, [resultsData, runCases, casesData]);

  const counts = useMemo(() => {
    const summary = {
      total: unifiedRows.length,
      passed: 0,
      failed: 0,
      blocked: 0,
      skipped: 0,
      notRun: 0,
    };
    for (const r of unifiedRows) {
      const s = (r.status || 'NOT_RUN').toUpperCase();
      if (s === 'PASSED') summary.passed += 1;
      else if (s === 'FAILED') summary.failed += 1;
      else if (s === 'BLOCKED') summary.blocked += 1;
      else if (s === 'SKIPPED') summary.skipped += 1;
      else summary.notRun += 1;
    }
    return summary;
  }, [unifiedRows]);

  const executedCount = counts.total - counts.notRun;
  const completionPct = counts.total > 0 ? Math.round((executedCount / counts.total) * 100) : 0;

  const handleOpenRecord = (row: UnifiedExecutionRow) => {
    setSelectedRow(row);
    const currentStatus = (row.status || 'NOT_RUN').toUpperCase();
    setStatusVal(currentStatus === 'NOT_RUN' ? 'PASSED' : currentStatus);
    setActualResult(row.latestResult?.notes || row.latestResult?.actual_result || '');
    setCommentVal('');
    setDialogOpen(true);
  };

  const handleSaveResult = (openBugAfter = false) => {
    if (!selectedRow) return;
    const draftTitle = `[Test Failure] ${selectedRow.case_key ? `${selectedRow.case_key}: ` : ''}${selectedRow.title}`;
    const draftSteps = [
      `Test Run: ${activeRun.run_key ? `${activeRun.run_key} — ` : ''}${activeRun.name} (Env: ${activeRun.environment || 'Staging'})`,
      `Test Case: ${selectedRow.case_key ? `${selectedRow.case_key} — ` : ''}${selectedRow.title}`,
      `Outcome: ${statusVal}`,
      `Actual Result: ${actualResult || 'Step failed verification'}`,
      commentVal ? `Notes: ${commentVal}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    recordMutation.mutate(
      {
        test_run_id: activeRun.id,
        test_case_id: selectedRow.test_case_id,
        status: statusVal,
        actual_result: actualResult || undefined,
        comments: commentVal || undefined,
      },
      {
        onSuccess: () => {
          toast.success(`Recorded "${statusVal}" for ${selectedRow.case_key || selectedRow.title}`);
          setDialogOpen(false);
          if (openBugAfter) {
            setBugDraft({ title: draftTitle, steps: draftSteps });
            setLogBugOpen(true);
          }
        },
        onError: (e) => toast.error(getErrorMessage(e)),
      }
    );
  };

  const handleTransition = (transitionId: string, label: string) => {
    transitionMutation.mutate(
      { id: activeRun.id, transition_id: transitionId },
      {
        onSuccess: () => toast.success(`Test run transitioned: ${label}`),
        onError: (e) => toast.error(getErrorMessage(e)),
      }
    );
  };

  const handleOpenManageCases = () => {
    const initialIds =
      runCases.length > 0
        ? (runCases as TestRunCaseItem[]).map((rc) => rc.test_case_id)
        : Array.from(new Set(unifiedRows.map((r) => r.test_case_id)));
    setDraftManageIds(initialIds);
    setManageOpen(true);
  };

  const handleSaveManageCases = () => {
    if (draftManageIds.length === 0) {
      toast.error('A test run must contain at least one test case');
      return;
    }
    updateCasesMutation.mutate(
      { runId: activeRun.id, testCaseIds: draftManageIds },
      {
        onSuccess: () => {
          toast.success('Run test cases updated');
          setManageOpen(false);
        },
        onError: (e) => toast.error(getErrorMessage(e)),
      },
    );
  };

  const runStatusColor = activeRun.status_color || '#6366f1';
  const scopeLabel = activeRun.milestone_name || activeRun.sprint_name;
  const isScopeMilestone = Boolean(activeRun.milestone_name);
  const isRunTerminal = ['completed', 'closed', 'aborted'].includes(
    (activeRun.status || '').toLowerCase(),
  );

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      {/* Header & Lifecycle Controls */}
      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 0.75, flexWrap: 'wrap' }}>
            <Button variant="outlined" size="small" onClick={onBack} sx={{ py: 0.5, px: 1.5, fontSize: 12 }}>
              ← All Runs
            </Button>
            {activeRun.run_key && (
              <Chip label={activeRun.run_key} size="small" variant="outlined" sx={{ fontWeight: 700, fontSize: 11 }} />
            )}
            <Typography sx={{ fontWeight: 600, fontSize: 18 }}>{activeRun.name}</Typography>
            <Chip
              label={activeRun.status || 'Planned'}
              size="small"
              sx={{
                fontSize: 11,
                fontWeight: 600,
                bgcolor: `${runStatusColor}22`,
                color: runStatusColor,
                border: `1px solid ${runStatusColor}55`,
              }}
            />
            {scopeLabel && (
              <Chip
                icon={
                  isScopeMilestone ? (
                    <FlagOutlinedIcon sx={{ fontSize: '13px !important' }} />
                  ) : (
                    <SprintOutlinedIcon sx={{ fontSize: '13px !important' }} />
                  )
                }
                label={scopeLabel}
                size="small"
                color="primary"
                variant="outlined"
                sx={{ height: 22, fontSize: 11 }}
              />
            )}
            {activeRun.module_name && (
              <Chip
                icon={<ViewModuleOutlinedIcon sx={{ fontSize: '13px !important' }} />}
                label={activeRun.module_name}
                size="small"
                variant="outlined"
                sx={{ height: 22, fontSize: 11 }}
              />
            )}
          </Box>
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
            Environment: {activeRun.environment || 'Staging'}
            {activeRun.assigned_to_name ? ` | Runner: ${activeRun.assigned_to_name}` : ''}
            {activeRun.created_by_name ? ` | Created by: ${activeRun.created_by_name}` : ''}
          </Typography>
        </Box>

        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
          {canUpdateRun && activeRun.project_id && !isRunTerminal && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<ChecklistIcon />}
              onClick={handleOpenManageCases}
              sx={{ py: 0.5, px: 1.5, fontSize: 12 }}
            >
              Manage Cases
            </Button>
          )}
          {canTransitionRun && validTransitions.length > 0 && validTransitions.map((t) => (
            <Button
              key={t.id}
              size="small"
              variant={t.name.toLowerCase().includes('abort') ? 'outlined' : 'contained'}
              color={t.name.toLowerCase().includes('abort') ? 'error' : 'primary'}
              loading={transitionMutation.isPending}
              onClick={() => handleTransition(t.id, t.name)}
              sx={{ py: 0.5, px: 1.5, fontSize: 12 }}
            >
              {t.name}
            </Button>
          ))}
        </Box>
      </Box>

      {/* Execution Summary Bar */}
      <Card sx={{ p: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2, mb: 1.25 }}>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
            <Chip label={`${counts.total} Total`} size="small" variant="outlined" sx={{ fontWeight: 600, fontSize: 11.5 }} />
            <Chip label={`${counts.passed} Passed`} size="small" sx={{ fontWeight: 600, fontSize: 11.5, bgcolor: '#22c55e22', color: '#22c55e' }} />
            <Chip label={`${counts.failed} Failed`} size="small" sx={{ fontWeight: 600, fontSize: 11.5, bgcolor: '#ef444422', color: '#ef4444' }} />
            <Chip label={`${counts.blocked} Blocked`} size="small" sx={{ fontWeight: 600, fontSize: 11.5, bgcolor: '#f9731622', color: '#f97316' }} />
            <Chip label={`${counts.skipped} Skipped`} size="small" sx={{ fontWeight: 600, fontSize: 11.5, bgcolor: '#6b728022', color: '#6b7280' }} />
            <Chip label={`${counts.notRun} Not Run`} size="small" sx={{ fontWeight: 600, fontSize: 11.5, bgcolor: '#94a3b822', color: '#94a3b8' }} />
          </Box>
          <Typography sx={{ fontSize: 12.5, fontWeight: 600, color: 'text.secondary' }}>
            Progress: {executedCount}/{counts.total} ({completionPct}%)
          </Typography>
        </Box>
        <LinearProgress
          variant="determinate"
          value={completionPct}
          sx={{ height: 6, borderRadius: 3 }}
        />
      </Card>

      {/* Test Cases Execution Table */}
      <Card sx={{ position: 'relative', overflow: 'hidden' }}>
        {isLoading && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2 }} />}
        <TableContainer>
          <Table sx={{ minWidth: 750 }}>
            <TableHead>
              <TableRow>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Test Case
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 130 }}>
                  Status
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 190 }}>
                  Run By (Runner)
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Notes / Actual Result
                </TableCell>
                {canExecuteRun && (
                  <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 130 }}>
                    Action
                  </TableCell>
                )}
              </TableRow>
            </TableHead>
            <TableBody>
              {unifiedRows.length === 0 && !isLoading ? (
                <TableRow>
                  <TableCell colSpan={canExecuteRun ? 5 : 4} sx={{ borderBottom: 0 }}>
                    <EmptyState
                      title="No test cases in this run"
                      description="Use Manage Cases above or create test cases in the Test Cases tab to execute them here"
                    />
                  </TableCell>
                </TableRow>
              ) : (
                unifiedRows.map((row) => {
                  const isExecuted = !!row.latestResult;
                  const rowScopeTag = row.milestone_name || row.sprint_name;
                  return (
                    <TableRow key={row.test_case_id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                      <TableCell sx={{ py: 1.5, fontSize: 14, fontWeight: 500 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                          {row.case_key && (
                            <Chip
                              label={row.case_key}
                              size="small"
                              variant="outlined"
                              sx={{ height: 20, fontSize: 10.5, fontWeight: 600 }}
                            />
                          )}
                          <Typography sx={{ fontSize: 14, fontWeight: 500 }}>{row.title}</Typography>
                        </Box>
                        {(rowScopeTag || row.module_name) && (
                          <Box sx={{ display: 'flex', gap: 0.5, mt: 0.4, flexWrap: 'wrap' }}>
                            {rowScopeTag && (
                              <Chip
                                label={rowScopeTag}
                                size="small"
                                color="primary"
                                variant="outlined"
                                sx={{ height: 18, fontSize: 10 }}
                              />
                            )}
                            {row.module_name && (
                              <Chip
                                label={row.module_name}
                                size="small"
                                variant="outlined"
                                sx={{ height: 18, fontSize: 10 }}
                              />
                            )}
                          </Box>
                        )}
                      </TableCell>
                      <TableCell sx={{ py: 1.5 }}>
                        <ExecutionStatusBadge status={row.status} />
                      </TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 13 }}>
                        {isExecuted ? (
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Avatar sx={{ width: 24, height: 24, fontSize: 10, bgcolor: 'primary.main' }}>
                              {getInitials(row.latestResult?.executed_by_name || activeRun.assigned_to_name || 'Admin')}
                            </Avatar>
                            <Box>
                              <Typography sx={{ fontSize: 12.5, fontWeight: 500, lineHeight: 1.2 }}>
                                {row.latestResult?.executed_by_name || activeRun.assigned_to_name || 'Admin'}
                              </Typography>
                              <Typography sx={{ fontSize: 10.5, color: 'text.secondary' }}>
                                {row.latestResult?.executed_at
                                  ? new Date(row.latestResult.executed_at).toLocaleDateString()
                                  : ''}
                                {` • Attempt #${row.attemptCount}`}
                              </Typography>
                            </Box>
                          </Box>
                        ) : (
                          <Typography sx={{ fontSize: 12.5, color: 'text.secondary', fontStyle: 'italic' }}>
                            Not executed yet
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 13, color: 'text.secondary' }}>
                        {row.latestResult?.notes || row.latestResult?.actual_result || '—'}
                      </TableCell>
                      {canExecuteRun && (
                        <TableCell sx={{ py: 1.5 }}>
                          <Button
                            size="small"
                            variant={isExecuted ? 'outlined' : 'contained'}
                            startIcon={isExecuted ? <ReplayIcon /> : <PlayArrowIcon />}
                            onClick={() => handleOpenRecord(row)}
                            sx={{ py: 0.5, px: 1.5, fontSize: 12 }}
                          >
                            {isExecuted ? 'Re-run' : 'Execute'}
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      {/* Record Execution Result Dialog */}
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle sx={{ fontSize: 16, fontWeight: 600 }}>
          Record Execution Result
          {selectedRow && (
            <Typography sx={{ fontSize: 12.5, color: 'text.secondary', fontWeight: 400, mt: 0.25 }}>
              {selectedRow.case_key ? `${selectedRow.case_key} — ` : ''}
              {selectedRow.title}
            </Typography>
          )}
        </DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: 1 }}>
          {testSteps.length > 0 && (
            <Box sx={{ p: 1.5, bgcolor: 'action.hover', borderRadius: 1.5, border: '1px solid', borderColor: 'divider' }}>
              <Typography sx={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', color: 'text.secondary', mb: 1 }}>
                Test Steps ({testSteps.length})
              </Typography>
              <Box sx={{ display: 'grid', gap: 1, maxHeight: 180, overflowY: 'auto' }}>
                {testSteps.map((step, i) => (
                  <Box key={step.id || i} sx={{ fontSize: 12.5 }}>
                    <Typography sx={{ fontSize: 12.5, fontWeight: 600 }}>
                      {step.step_number || i + 1}. {step.action || step.instruction}
                    </Typography>
                    {(step.expected_result || step.expected_outcome) && (
                      <Typography sx={{ fontSize: 11.5, color: 'success.main', pl: 1.5 }}>
                        Expected: {step.expected_result || step.expected_outcome}
                      </Typography>
                    )}
                  </Box>
                ))}
              </Box>
            </Box>
          )}

          <Divider />

          <Box>
            <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 0.5 }}>Outcome Status</Typography>
            <Select
              fullWidth
              size="small"
              value={statusVal}
              onChange={(e) => setStatusVal(e.target.value)}
            >
              <MenuItem value="PASSED">Passed</MenuItem>
              <MenuItem value="FAILED">Failed</MenuItem>
              <MenuItem value="BLOCKED">Blocked</MenuItem>
              <MenuItem value="SKIPPED">Skipped</MenuItem>
            </Select>
          </Box>
          <TextField
            label="Actual Result"
            fullWidth
            size="small"
            multiline
            minRows={2}
            placeholder="Describe what happened during verification..."
            value={actualResult}
            onChange={(e) => setActualResult(e.target.value)}
          />
          <TextField
            label="Comments / Notes"
            fullWidth
            size="small"
            multiline
            minRows={2}
            value={commentVal}
            onChange={(e) => setCommentVal(e.target.value)}
          />

          {statusVal === 'FAILED' && canCreateIssue && (
            <Box sx={{ p: 1.5, bgcolor: 'action.hover', border: '1px dashed', borderColor: 'error.main', borderRadius: 1.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
              <Typography sx={{ fontSize: 12.5, fontWeight: 600, color: 'error.main' }}>
                Test Failed: Defect Logging Available
              </Typography>
              <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>
                Log a bug immediately with prefilled steps, assign to developers and squads.
              </Typography>
              <Button
                variant="outlined"
                color="error"
                size="small"
                loading={recordMutation.isPending}
                onClick={() => handleSaveResult(true)}
                sx={{ alignSelf: 'flex-start', fontSize: 12 }}
              >
                Save &amp; Log Bug
              </Button>
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="outlined" onClick={() => setDialogOpen(false)} size="small">
            Cancel
          </Button>
          <Button onClick={() => handleSaveResult(false)} loading={recordMutation.isPending} size="small">
            Save Result
          </Button>
        </DialogActions>
      </Dialog>

      {/* Manage Scoped Test Cases Dialog */}
      <Dialog open={manageOpen} onClose={() => setManageOpen(false)} fullWidth maxWidth="md">
        <DialogTitle sx={{ fontSize: 16, fontWeight: 600 }}>
          Manage Test Cases — {activeRun.name}
          <Typography sx={{ fontSize: 12.5, color: 'text.secondary', fontWeight: 400, mt: 0.25 }}>
            Add or remove test cases in this run. Cases with recorded execution results remain locked.
          </Typography>
        </DialogTitle>
        <DialogContent sx={{ pt: '12px !important' }}>
          {activeRun.project_id && (
            <RunCasePicker
              projectId={activeRun.project_id}
              isWaterfall={isWaterfall}
              sprints={hierarchy.sprints}
              milestones={hierarchy.milestones}
              modules={hierarchy.modules}
              selectedIds={draftManageIds}
              lockedIds={executedCaseIds}
              initialSprintFilter={activeRun.sprint_id || ''}
              initialMilestoneFilter={activeRun.milestone_id || ''}
              initialModuleFilter={activeRun.project_module_id || ''}
              onChange={setDraftManageIds}
            />
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="outlined" onClick={() => setManageOpen(false)} size="small">
            Cancel
          </Button>
          <Button
            onClick={handleSaveManageCases}
            loading={updateCasesMutation.isPending}
            size="small"
          >
            Save Cases ({draftManageIds.length})
          </Button>
        </DialogActions>
      </Dialog>

      {logBugOpen && bugDraft && (
        <CreateIssueModal
          open={logBugOpen}
          onClose={() => {
            setLogBugOpen(false);
            setBugDraft(null);
          }}
          defaultProjectId={activeRun.project_id}
          defaultTitle={bugDraft.title}
          defaultSteps={bugDraft.steps}
          defaultIsBug={true}
        />
      )}
    </Box>
  );
}
