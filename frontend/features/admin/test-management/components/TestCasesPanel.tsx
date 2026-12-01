'use client';

import { useState, useEffect, useMemo } from 'react';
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
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import MuiButton from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Tooltip from '@mui/material/Tooltip';
import TextField from '@mui/material/TextField';
import InputAdornment from '@mui/material/InputAdornment';
import AddIcon from '@mui/icons-material/Add';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import SearchIcon from '@mui/icons-material/Search';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import SprintOutlinedIcon from '@mui/icons-material/DirectionsRunOutlined';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import ViewModuleOutlinedIcon from '@mui/icons-material/ViewModuleOutlined';
import ClearIcon from '@mui/icons-material/Clear';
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
import { useTestCases } from '../hooks/useTestCases';
import { useProjectHierarchy, isWaterfallMethodology } from '../hooks/useProjectHierarchy';
import type { TestCase, TestRun } from '../types/test-management.types';
import type { Project } from '@/features/admin/projects/types/projects.types';
import CreateTestCaseModal from './CreateTestCaseModal';
import CreateTestRunModal from './CreateTestRunModal';
import TestCaseDetailDrawer from './TestCaseDetailDrawer';

interface Props {
  projects?: Project[];
  projectId?: string;
  sprintId?: string;
  milestoneId?: string;
  moduleId?: string;
  onProjectChange?: (projectId: string) => void;
  onSprintChange?: (sprintId: string) => void;
  onMilestoneChange?: (milestoneId: string) => void;
  onModuleChange?: (moduleId: string) => void;
  onClearScope?: () => void;
  onRunCreated?: (run: TestRun) => void;
}

export default function TestCasesPanel({
  projects = [],
  projectId,
  sprintId,
  milestoneId,
  moduleId,
  onProjectChange,
  onSprintChange,
  onMilestoneChange,
  onModuleChange,
  onClearScope,
  onRunCreated,
}: Props) {
  const toast = useToast();
  const { canAny } = useTenantPermissions();
  const canCreateCase = canAny(PERMISSIONS.testCasesCreate);
  const canCreateRun = canAny(PERMISSIONS.testRunsCreate);

  const [createOpen, setCreateOpen] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [runModalOpen, setRunModalOpen] = useState(false);
  const [selectedCase, setSelectedCase] = useState<TestCase | null>(null);
  const [selectedCaseIds, setSelectedCaseIds] = useState<string[]>([]);
  const [selectedCasesProjectId, setSelectedCasesProjectId] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const selectedProject = projects.find((p) => p.id === projectId);
  const isWaterfall = isWaterfallMethodology(selectedProject?.methodology_name);
  const hierarchy = useProjectHierarchy(projectId || undefined, { enabled: Boolean(projectId) });

  const scopedModules = useMemo(() => {
    if (!projectId) return [];
    if (isWaterfall) {
      return milestoneId
        ? hierarchy.modules.filter((m) => m.milestone_id === milestoneId)
        : hierarchy.modules;
    }
    return sprintId
      ? hierarchy.modules.filter((m) => m.sprint_id === sprintId)
      : hierarchy.modules;
  }, [projectId, isWaterfall, sprintId, milestoneId, hierarchy.modules]);

  const { data, isLoading } = useTestCases({
    project_id: projectId || undefined,
    sprint_id: sprintId || undefined,
    milestone_id: milestoneId || undefined,
    project_module_id: moduleId || undefined,
    search: debouncedSearch || undefined,
  });

  const testCases = useMemo(() => (data?.items ?? []) as TestCase[], [data?.items]);
  const hasActiveFilters = Boolean(projectId || sprintId || milestoneId || moduleId || search.trim());

  useEffect(() => {
    if (projectId && selectedCasesProjectId && projectId !== selectedCasesProjectId) {
      setSelectedCaseIds([]);
      setSelectedCasesProjectId('');
    }
  }, [projectId, selectedCasesProjectId]);

  const activeSelectionProjectId = selectedCasesProjectId || projectId || '';
  const selectedSet = useMemo(() => new Set(selectedCaseIds), [selectedCaseIds]);

  const eligibleVisibleCases = useMemo(() => {
    const targetProj = activeSelectionProjectId || testCases[0]?.project_id || '';
    return testCases.filter(
      (tc) =>
        tc.state_category !== 'CLOSED' &&
        (targetProj ? !tc.project_id || tc.project_id === targetProj : true),
    );
  }, [testCases, activeSelectionProjectId]);

  const allEligibleSelected =
    eligibleVisibleCases.length > 0 && eligibleVisibleCases.every((tc) => selectedSet.has(tc.id));
  const someEligibleSelected =
    eligibleVisibleCases.some((tc) => selectedSet.has(tc.id)) && !allEligibleSelected;

  const handleToggleCase = (tc: TestCase) => {
    const next = selectedSet.has(tc.id)
      ? selectedCaseIds.filter((id) => id !== tc.id)
      : [...selectedCaseIds, tc.id];
    setSelectedCaseIds(next);
    if (next.length === 0) {
      setSelectedCasesProjectId('');
    } else if (!selectedCasesProjectId && tc.project_id) {
      setSelectedCasesProjectId(tc.project_id);
    }
  };

  const handleToggleAllEligible = () => {
    if (allEligibleSelected) {
      const eligibleIds = new Set(eligibleVisibleCases.map((tc) => tc.id));
      const next = selectedCaseIds.filter((id) => !eligibleIds.has(id));
      setSelectedCaseIds(next);
      if (next.length === 0) setSelectedCasesProjectId('');
    } else {
      const next = [...selectedCaseIds];
      const nextSet = new Set(next);
      let resolvedProj = selectedCasesProjectId;
      for (const tc of eligibleVisibleCases) {
        if (!resolvedProj && tc.project_id) resolvedProj = tc.project_id;
        if (!nextSet.has(tc.id)) {
          next.push(tc.id);
          nextSet.add(tc.id);
        }
      }
      setSelectedCaseIds(next);
      if (resolvedProj) setSelectedCasesProjectId(resolvedProj);
    }
  };

  const handleClearSelection = () => {
    setSelectedCaseIds([]);
    setSelectedCasesProjectId('');
  };

  const handleClearAll = () => {
    setSearch('');
    setDebouncedSearch('');
    onClearScope?.();
  };

  const activeSprintName = hierarchy.sprints.find((s) => s.id === sprintId)?.sprint_name;
  const activeMilestoneName = hierarchy.milestones.find((m) => m.id === milestoneId)?.milestone_name;
  const activeModuleName = hierarchy.modules.find((m) => m.id === moduleId)?.module_name;

  return (
    <Box sx={{ flex: 1, minWidth: 0, display: 'grid', gap: 2.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1.5 }}>
        <Box>
          <Typography sx={{ fontWeight: 600, fontSize: 18 }}>
            {activeModuleName || activeSprintName || activeMilestoneName || selectedProject?.name || 'All Test Cases'}
          </Typography>
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
            Filter by Project, Sprint/Milestone, or Module to organize test specifications
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          {canCreateRun && selectedCaseIds.length > 0 && (
            <>
              <MuiButton
                size="small"
                color="inherit"
                onClick={handleClearSelection}
                sx={{ textTransform: 'none', fontSize: 12.5 }}
              >
                Clear Selection
              </MuiButton>
              <Button
                variant="contained"
                color="success"
                startIcon={<PlayArrowIcon />}
                onClick={() => setRunModalOpen(true)}
                sx={{ py: 0.75, px: 2, fontSize: 13 }}
              >
                {`Create Test Run (${selectedCaseIds.length})`}
              </Button>
            </>
          )}
          <MuiButton
            variant="outlined"
            size="small"
            startIcon={<DownloadOutlinedIcon />}
            disabled={exportingCsv}
            onClick={async () => {
              setExportingCsv(true);
              try {
                await downloadCsv(ENDPOINTS.testCases.exportCsv, 'test_cases.csv', {
                  project_id: projectId,
                  sprint_id: sprintId,
                  milestone_id: milestoneId,
                  project_module_id: moduleId,
                  search: debouncedSearch,
                });
                toast.success('Exported test_cases.csv');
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
          {canCreateCase && (
            <Button
              startIcon={<AddIcon />}
              onClick={() => setCreateOpen(true)}
              sx={{ py: 0.75, px: 2, fontSize: 13 }}
            >
              New Case
            </Button>
          )}
        </Box>
      </Box>

      {/* Unified Filter Bar */}
      <Card sx={{ p: 2 }}>
        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
          <TextField
            size="small"
            placeholder="Search test cases..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ flex: '1 1 180px', minWidth: 160 }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                  </InputAdornment>
                ),
              },
            }}
          />

          <FormControl size="small" sx={{ minWidth: 165 }}>
            <InputLabel shrink>Project</InputLabel>
            <Select
              displayEmpty
              notched
              label="Project"
              value={projectId || ''}
              onChange={(e) => onProjectChange?.(e.target.value as string)}
            >
              <MenuItem value="">
                <em>All Projects</em>
              </MenuItem>
              {projects.map((p) => (
                <MenuItem key={p.id} value={p.id}>
                  {p.name}
                  {p.key ? ` (${p.key})` : ''}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          {isWaterfall ? (
            <FormControl size="small" sx={{ minWidth: 155 }} disabled={!projectId}>
              <InputLabel shrink>Milestone</InputLabel>
              <Select
                displayEmpty
                notched
                label="Milestone"
                value={milestoneId || ''}
                onChange={(e) => onMilestoneChange?.(e.target.value as string)}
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
            <FormControl size="small" sx={{ minWidth: 155 }} disabled={!projectId}>
              <InputLabel shrink>Sprint</InputLabel>
              <Select
                displayEmpty
                notched
                label="Sprint"
                value={sprintId || ''}
                onChange={(e) => onSprintChange?.(e.target.value as string)}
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

          <FormControl size="small" sx={{ minWidth: 155 }} disabled={!projectId}>
            <InputLabel shrink>Module</InputLabel>
            <Select
              displayEmpty
              notched
              label="Module"
              value={moduleId || ''}
              onChange={(e) => onModuleChange?.(e.target.value as string)}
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

          {hasActiveFilters && (
            <MuiButton
              size="small"
              color="inherit"
              startIcon={<ClearIcon fontSize="small" />}
              onClick={handleClearAll}
              sx={{ textTransform: 'none', fontSize: 12.5, whiteSpace: 'nowrap' }}
            >
              Clear Filters
            </MuiButton>
          )}
        </Box>
      </Card>

      <Card sx={{ position: 'relative', overflow: 'hidden' }}>
        {isLoading && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2 }} />}
        <TableContainer>
          <Table sx={{ minWidth: 760 }}>
            <TableHead>
              <TableRow>
                {canCreateRun && (
                  <TableCell sx={{ py: 1.5, width: 44, px: 1 }}>
                    <Checkbox
                      size="small"
                      checked={allEligibleSelected}
                      indeterminate={someEligibleSelected}
                      disabled={eligibleVisibleCases.length === 0}
                      onChange={handleToggleAllEligible}
                      slotProps={{ input: { 'aria-label': 'Select all visible test cases' } }}
                    />
                  </TableCell>
                )}
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Title
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 130 }}>
                  Status
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', minWidth: 220 }}>
                  Project / Sprint / Module
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 110 }}>
                  Priority
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 110 }}>
                  Type
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 145 }}>
                  Created By
                </TableCell>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary', width: 110 }}>
                  Created
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {testCases.length === 0 && !isLoading ? (
                <TableRow>
                  <TableCell colSpan={canCreateRun ? 8 : 7} sx={{ borderBottom: 0 }}>
                    <EmptyState
                      title="No test cases found"
                      description="Create a test case or adjust your Project / Sprint / Module filter"
                    />
                  </TableCell>
                </TableRow>
              ) : (
                testCases.map((tc) => {
                  const scopeContainer = tc.milestone_name || tc.sprint_name;
                  const isMs = Boolean(tc.milestone_name);
                  const isChecked = selectedSet.has(tc.id);
                  const isOtherProject = Boolean(
                    canCreateRun &&
                      activeSelectionProjectId &&
                      tc.project_id &&
                      tc.project_id !== activeSelectionProjectId,
                  );
                  return (
                    <TableRow
                      key={tc.id}
                      hover
                      selected={isChecked}
                      onClick={() => setSelectedCase(tc)}
                      sx={{ cursor: 'pointer', '&:last-child td': { borderBottom: 0 } }}
                    >
                      {canCreateRun && (
                        <TableCell
                          sx={{ py: 1.5, px: 1 }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {tc.state_category === 'CLOSED' ? (
                            <Tooltip title="Deprecated test cases cannot be added to a test run">
                              <span>
                                <Checkbox size="small" disabled checked={false} />
                              </span>
                            </Tooltip>
                          ) : isOtherProject ? (
                            <Tooltip title="Test runs can only include cases from one project">
                              <span>
                                <Checkbox size="small" disabled checked={false} />
                              </span>
                            </Tooltip>
                          ) : (
                            <Checkbox
                              size="small"
                              checked={isChecked}
                              onClick={(e) => e.stopPropagation()}
                              onChange={() => handleToggleCase(tc)}
                              slotProps={{ input: { 'aria-label': `Select ${tc.case_key || tc.title}` } }}
                            />
                          )}
                        </TableCell>
                      )}
                      <TableCell sx={{ py: 1.5, fontSize: 14 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          {tc.case_key && (
                            <Chip
                              label={tc.case_key}
                              size="small"
                              color="default"
                              variant="outlined"
                              sx={{ height: 20, fontSize: 10.5, fontWeight: 600 }}
                            />
                          )}
                          <Typography sx={{ fontWeight: 500, fontSize: 14 }}>{tc.title}</Typography>
                        </Box>
                        {tc.description && (
                          <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary', maxWidth: 320, mt: 0.25 }}>
                            {tc.description}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell sx={{ py: 1.5 }}>
                        <Chip
                          size="small"
                          variant="outlined"
                          label={
                            <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                              <Box
                                sx={{
                                  width: 7,
                                  height: 7,
                                  borderRadius: '50%',
                                  bgcolor: tc.state_color || '#6B7280',
                                  flexShrink: 0,
                                }}
                              />
                              <span>{tc.state_name || 'Draft'}</span>
                            </Box>
                          }
                          sx={{
                            fontSize: 11.5,
                            fontWeight: 600,
                            height: 24,
                            borderColor: tc.state_color || 'divider',
                            color: 'text.primary',
                          }}
                        />
                      </TableCell>
                      <TableCell sx={{ py: 1.5 }}>
                        <Box sx={{ display: 'grid', gap: 0.5 }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <FolderOpenOutlinedIcon sx={{ fontSize: 13.5, color: 'text.secondary' }} />
                            <Typography sx={{ fontSize: 12.5, fontWeight: 600 }}>
                              {tc.project_name || '—'}
                            </Typography>
                          </Box>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap' }}>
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
                            {tc.module_name && (
                              <Chip
                                icon={<ViewModuleOutlinedIcon sx={{ fontSize: '12px !important' }} />}
                                label={tc.module_name}
                                size="small"
                                variant="outlined"
                                sx={{ height: 20, fontSize: 10.5 }}
                              />
                            )}
                            {!scopeContainer && !tc.module_name && (
                              <Typography variant="caption" sx={{ color: 'text.disabled', fontStyle: 'italic' }}>
                                Unassigned
                              </Typography>
                            )}
                          </Box>
                        </Box>
                      </TableCell>
                      <TableCell sx={{ py: 1.5 }}>
                        <Chip
                          label={tc.priority_name || tc.priority || 'medium'}
                          size="small"
                          sx={{ fontSize: 11, height: 22, textTransform: 'capitalize' }}
                        />
                      </TableCell>
                      <TableCell sx={{ py: 1.5 }}>
                        <Chip
                          label={tc.execution_type_name || tc.test_type || 'MANUAL'}
                          size="small"
                          variant="outlined"
                          sx={{ fontSize: 11, height: 22 }}
                        />
                      </TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 13 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Avatar sx={{ width: 24, height: 24, fontSize: 11, bgcolor: 'primary.main' }}>
                            {getInitials(tc.created_by_name || 'Admin')}
                          </Avatar>
                          <Typography sx={{ fontSize: 13, fontWeight: 500 }}>
                            {tc.created_by_name || 'Admin'}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell sx={{ py: 1.5, fontSize: 13, color: 'text.secondary' }}>
                        {tc.created_at ? new Date(tc.created_at).toLocaleDateString() : '—'}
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
          projectId={selectedCasesProjectId || projectId}
          initialSprintId={sprintId}
          initialMilestoneId={milestoneId}
          initialModuleId={moduleId}
          initialSelectedCaseIds={selectedCaseIds}
          open={runModalOpen}
          onClose={() => setRunModalOpen(false)}
          onCreated={(createdRun) => {
            handleClearSelection();
            onRunCreated?.(createdRun);
          }}
        />
      )}

      {canCreateCase && (
        <CreateTestCaseModal
          projectId={projectId}
          defaultProjectId={projectId}
          defaultSprintId={sprintId}
          defaultMilestoneId={milestoneId}
          defaultModuleId={moduleId}
          open={createOpen}
          onClose={() => setCreateOpen(false)}
        />
      )}

      <TestCaseDetailDrawer
        testCase={selectedCase}
        projects={projects}
        open={!!selectedCase}
        onClose={() => setSelectedCase(null)}
        onUpdated={(updated) => setSelectedCase(updated)}
      />
    </Box>
  );
}
