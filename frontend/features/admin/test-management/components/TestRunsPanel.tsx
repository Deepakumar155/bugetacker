'use client';

import { useEffect, useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import LinearProgress from '@mui/material/LinearProgress';
import Chip from '@mui/material/Chip';
import Avatar from '@mui/material/Avatar';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import MuiButton from '@mui/material/Button';
import AddIcon from '@mui/icons-material/Add';
import ClearIcon from '@mui/icons-material/Clear';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import SprintOutlinedIcon from '@mui/icons-material/DirectionsRunOutlined';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import ViewModuleOutlinedIcon from '@mui/icons-material/ViewModuleOutlined';
import Button from '@/components/ui/Button/Button';
import Card from '@/components/ui/Card/Card';
import EmptyState from '@/components/data-display/EmptyState/EmptyState';
import { useToast } from '@/components/feedback/Toast/Toast';
import { ENDPOINTS } from '@/api/endpoints';
import { getErrorMessage } from '@/lib/api-error';
import { downloadCsv } from '@/lib/csv-export';
import { getInitials } from '@/lib/utils';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import { useTestRuns } from '../hooks/useTestRuns';
import { useProjectHierarchy, isWaterfallMethodology } from '../hooks/useProjectHierarchy';
import type { TestRun } from '../types/test-management.types';
import type { Project } from '@/features/admin/projects/types/projects.types';
import CreateTestRunModal from './CreateTestRunModal';
import ExecutionConsole from './ExecutionConsole';

interface Props {
  projects?: Project[];
  projectId?: string;
  initialSelectedRun?: TestRun | null;
  onConsumeInitialRun?: () => void;
}

export default function TestRunsPanel({
  projects = [],
  projectId,
  initialSelectedRun,
  onConsumeInitialRun,
}: Props) {
  const toast = useToast();
  const { canAny } = useTenantPermissions();
  const canCreateRun = canAny(PERMISSIONS.testRunsCreate);
  const canExecuteRun = canAny(PERMISSIONS.testRunsExecute);

  const [createOpen, setCreateOpen] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [selectedRun, setSelectedRun] = useState<TestRun | null>(null);
  const [sprintFilter, setSprintFilter] = useState('');
  const [milestoneFilter, setMilestoneFilter] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');

  useEffect(() => {
    if (initialSelectedRun) {
      setSelectedRun(initialSelectedRun);
      onConsumeInitialRun?.();
    }
  }, [initialSelectedRun, onConsumeInitialRun]);

  useEffect(() => {
    setSprintFilter('');
    setMilestoneFilter('');
    setModuleFilter('');
  }, [projectId]);

  const selectedProject = projects.find((p) => p.id === projectId);
  const isWaterfall = isWaterfallMethodology(selectedProject?.methodology_name);
  const hierarchy = useProjectHierarchy(projectId || undefined, { enabled: Boolean(projectId) });

  const scopedModules = useMemo(() => {
    if (!projectId) return [];
    if (isWaterfall) {
      return milestoneFilter
        ? hierarchy.modules.filter((m) => m.milestone_id === milestoneFilter)
        : hierarchy.modules;
    }
    return sprintFilter
      ? hierarchy.modules.filter((m) => m.sprint_id === sprintFilter)
      : hierarchy.modules;
  }, [projectId, isWaterfall, sprintFilter, milestoneFilter, hierarchy.modules]);

  const queryParams = useMemo(() => {
    const p: Record<string, unknown> = {};
    if (projectId) p.project_id = projectId;
    if (!isWaterfall && sprintFilter) p.sprint_id = sprintFilter;
    if (isWaterfall && milestoneFilter) p.milestone_id = milestoneFilter;
    if (moduleFilter) p.project_module_id = moduleFilter;
    return Object.keys(p).length > 0 ? p : undefined;
  }, [projectId, isWaterfall, sprintFilter, milestoneFilter, moduleFilter]);

  const { data, isLoading } = useTestRuns(queryParams);
  const runs = (data?.items ?? []) as TestRun[];
  const hasRunFilters = Boolean(sprintFilter || milestoneFilter || moduleFilter);

  if (selectedRun) {
    return <ExecutionConsole testRun={selectedRun} onBack={() => setSelectedRun(null)} />;
  }

  return (
    <Box sx={{ display: 'grid', gap: 2.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1.5 }}>
        <Box>
          <Typography sx={{ fontWeight: 600, fontSize: 18 }}>Test Runs</Typography>
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
            Execute test cycles, log results, and track pass/fail metrics
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <MuiButton
            variant="outlined"
            size="small"
            startIcon={<DownloadOutlinedIcon />}
            disabled={exportingCsv}
            onClick={async () => {
              setExportingCsv(true);
              try {
                await downloadCsv(ENDPOINTS.testRuns.exportCsv, 'test_runs.csv', queryParams);
                toast.success('Exported test_runs.csv');
              } catch (err) {
                toast.error(getErrorMessage(err));
              } finally {
                setExportingCsv(false);
              }
            }}
            sx={{ py: 0.7, px: 1.75, fontSize: 13, textTransform: 'none', borderRadius: '8px', fontWeight: 600 }}
          >
            {exportingCsv ? 'Exporting...' : 'Export CSV'}
          </MuiButton>
          {canCreateRun && (
            <Button
              startIcon={<AddIcon />}
              onClick={() => setCreateOpen(true)}
              sx={{ py: 0.75, px: 2, fontSize: 13 }}
            >
              New Run
            </Button>
          )}
        </Box>
      </Box>

      {projectId && (
        <Card sx={{ p: 1.75 }}>
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
            {isWaterfall ? (
              <FormControl size="small" sx={{ minWidth: 180 }}>
                <InputLabel shrink>Milestone</InputLabel>
                <Select
                  displayEmpty
                  notched
                  label="Milestone"
                  value={milestoneFilter}
                  onChange={(e) => {
                    setMilestoneFilter(e.target.value as string);
                    setModuleFilter('');
                  }}
                >
                  <MenuItem value="">
                    <em>All Milestones</em>
                  </MenuItem>
                  {hierarchy.milestones.map((ms) => (
                    <MenuItem key={ms.id} value={ms.id}>
                      {ms.milestone_name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            ) : (
              <FormControl size="small" sx={{ minWidth: 180 }}>
                <InputLabel shrink>Sprint</InputLabel>
                <Select
                  displayEmpty
                  notched
                  label="Sprint"
                  value={sprintFilter}
                  onChange={(e) => {
                    setSprintFilter(e.target.value as string);
                    setModuleFilter('');
                  }}
                >
                  <MenuItem value="">
                    <em>All Sprints</em>
                  </MenuItem>
                  {hierarchy.sprints.map((s) => (
                    <MenuItem key={s.id} value={s.id}>
                      {s.sprint_name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}

            <FormControl size="small" sx={{ minWidth: 180 }}>
              <InputLabel shrink>Module</InputLabel>
              <Select
                displayEmpty
                notched
                label="Module"
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value as string)}
              >
                <MenuItem value="">
                  <em>All Modules</em>
                </MenuItem>
                {scopedModules.map((m) => (
                  <MenuItem key={m.id} value={m.id}>
                    {m.module_name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            {hasRunFilters && (
              <MuiButton
                size="small"
                color="inherit"
                startIcon={<ClearIcon fontSize="small" />}
                onClick={() => {
                  setSprintFilter('');
                  setMilestoneFilter('');
                  setModuleFilter('');
                }}
                sx={{ textTransform: 'none', fontSize: 12.5 }}
              >
                Clear Filters
              </MuiButton>
            )}
          </Box>
        </Card>
      )}

      <Card sx={{ position: 'relative', overflow: 'hidden' }}>
        {isLoading && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2 }} />}
        <TableContainer>
          <Table sx={{ minWidth: 720 }}>
            <TableHead>
              <TableRow>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Run Name &amp; Scope
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 125 }}>
                  Environment
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 165 }}>
                  Run By (Runner)
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 145 }}>
                  Created By
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 185 }}>
                  Status &amp; Results
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 110 }}>
                  Created
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 110 }}>
                  Action
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {runs.length === 0 && !isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} sx={{ borderBottom: 0 }}>
                    <EmptyState
                      title="No test runs found"
                      description="Create a test run to start executing test cases"
                    />
                  </TableCell>
                </TableRow>
              ) : (
                runs.map((run) => {
                  const statusLabel = run.status || 'Planned';
                  const statusColor = run.status_color || '#6366f1';
                  const isTerminal = ['completed', 'closed', 'aborted'].includes(
                    statusLabel.toLowerCase(),
                  );
                  const summary = run.summary;
                  const scopeContainer = run.milestone_name || run.sprint_name;
                  const isMs = Boolean(run.milestone_name);
                  return (
                    <TableRow
                      key={run.id}
                      hover
                      onClick={() => setSelectedRun(run)}
                      sx={{ cursor: 'pointer', '&:last-child td': { borderBottom: 0 } }}
                    >
                      <TableCell sx={{ py: 1.5, fontSize: 14, fontWeight: 500 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                          {run.run_key && (
                            <Chip
                              label={run.run_key}
                              size="small"
                              variant="outlined"
                              sx={{ height: 20, fontSize: 10.5, fontWeight: 700 }}
                            />
                          )}
                          <Typography sx={{ fontWeight: 500, fontSize: 14 }}>{run.name}</Typography>
                        </Box>
                        {(scopeContainer || run.module_name) && (
                          <Box sx={{ display: 'flex', gap: 0.5, mt: 0.5, flexWrap: 'wrap' }}>
                            {scopeContainer && (
                              <Chip
                                icon={
                                  isMs ? (
                                    <FlagOutlinedIcon sx={{ fontSize: '12px !important' }} />
                                  ) : (
                                    <SprintOutlinedIcon sx={{ fontSize: '12px !important' }} />
                                  )
                                }
                                label={scopeContainer}
                                size="small"
                                color="primary"
                                variant="outlined"
                                sx={{ height: 20, fontSize: 10.5 }}
                              />
                            )}
                            {run.module_name && (
                              <Chip
                                icon={<ViewModuleOutlinedIcon sx={{ fontSize: '12px !important' }} />}
                                label={run.module_name}
                                size="small"
                                variant="outlined"
                                sx={{ height: 20, fontSize: 10.5 }}
                              />
                            )}
                          </Box>
                        )}
                        {run.description && (
                          <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.35 }}>
                            {run.description}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 13 }}>
                        <Chip label={run.environment || 'Staging'} size="small" variant="outlined" sx={{ fontSize: 11, height: 22 }} />
                      </TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 13 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Avatar sx={{ width: 24, height: 24, fontSize: 11, bgcolor: run.assigned_to_name ? 'secondary.main' : 'primary.main' }}>
                            {getInitials(run.assigned_to_name || run.created_by_name || 'Admin')}
                          </Avatar>
                          <Box>
                            <Typography sx={{ fontSize: 13, fontWeight: 500, lineHeight: 1.2 }}>
                              {run.assigned_to_name || run.created_by_name || 'Admin'}
                            </Typography>
                            <Typography sx={{ fontSize: 10.5, color: 'text.secondary' }}>
                              {run.assigned_to_name ? 'Assigned Runner' : 'Runner'}
                            </Typography>
                          </Box>
                        </Box>
                      </TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 13 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                          <Avatar sx={{ width: 22, height: 22, fontSize: 10, bgcolor: 'primary.main' }}>
                            {getInitials(run.created_by_name || 'Admin')}
                          </Avatar>
                          <Typography sx={{ fontSize: 12.5 }}>
                            {run.created_by_name || 'Admin'}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 13 }}>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, alignItems: 'flex-start' }}>
                          <Chip
                            label={statusLabel}
                            size="small"
                            sx={{
                              fontSize: 11,
                              height: 22,
                              fontWeight: 600,
                              bgcolor: `${statusColor}22`,
                              color: statusColor,
                              border: `1px solid ${statusColor}55`,
                            }}
                          />
                          {summary && summary.total > 0 && (
                            <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                              <Chip label={`${summary.passed}P`} size="small" sx={{ height: 18, fontSize: 10, fontWeight: 600, bgcolor: '#22c55e22', color: '#22c55e' }} />
                              <Chip label={`${summary.failed}F`} size="small" sx={{ height: 18, fontSize: 10, fontWeight: 600, bgcolor: '#ef444422', color: '#ef4444' }} />
                              {summary.not_run > 0 && (
                                <Chip label={`${summary.not_run} NR`} size="small" sx={{ height: 18, fontSize: 10, fontWeight: 600, bgcolor: '#94a3b822', color: '#94a3b8' }} />
                              )}
                              <Chip label={`${summary.total} Total`} size="small" variant="outlined" sx={{ height: 18, fontSize: 10 }} />
                            </Box>
                          )}
                        </Box>
                      </TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 13, color: 'text.secondary' }}>
                        {run.created_at ? new Date(run.created_at).toLocaleDateString() : '—'}
                      </TableCell>
                      <TableCell sx={{ py: 1.5 }}>
                        <Button
                          size="small"
                          variant={isTerminal || !canExecuteRun ? 'outlined' : 'contained'}
                          startIcon={
                            isTerminal || !canExecuteRun ? (
                              <VisibilityOutlinedIcon />
                            ) : (
                              <PlayArrowIcon />
                            )
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedRun(run);
                          }}
                          sx={{ py: 0.5, px: 1.5, fontSize: 12 }}
                        >
                          {isTerminal || !canExecuteRun ? 'View' : 'Execute'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      {canCreateRun && (
        <CreateTestRunModal
          projectId={projectId}
          initialSprintId={sprintFilter}
          initialMilestoneId={milestoneFilter}
          initialModuleId={moduleFilter}
          open={createOpen}
          onClose={() => setCreateOpen(false)}
        />
      )}
    </Box>
  );
}
