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
import Chip from '@mui/material/Chip';
import Avatar from '@mui/material/Avatar';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import MuiButton from '@mui/material/Button';
import AddIcon from '@mui/icons-material/Add';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import SprintOutlinedIcon from '@mui/icons-material/DirectionsRunOutlined';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import ViewModuleOutlinedIcon from '@mui/icons-material/ViewModuleOutlined';
import ClearIcon from '@mui/icons-material/Clear';
import Button from '@/components/ui/Button/Button';
import Card from '@/components/ui/Card/Card';
import EmptyState from '@/components/data-display/EmptyState/EmptyState';
import { getInitials } from '@/lib/utils';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import { useTestCases } from '../hooks/useTestCases';
import { useProjectHierarchy, isWaterfallMethodology } from '../hooks/useProjectHierarchy';
import type { TestCase, TestSuite } from '../types/test-management.types';
import type { Project } from '@/features/admin/projects/types/projects.types';
import CreateTestCaseModal from './CreateTestCaseModal';
import TestCaseDetailDrawer from './TestCaseDetailDrawer';

interface Props {
  selectedSuite: TestSuite | null;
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
}

export default function TestCasesPanel({
  selectedSuite,
  projects = [],
  projectId,
  sprintId,
  milestoneId,
  moduleId,
  onSprintChange,
  onMilestoneChange,
  onModuleChange,
  onClearScope,
}: Props) {
  const { canAny } = useTenantPermissions();
  const canCreateCase = canAny(PERMISSIONS.testCasesCreate);

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedCase, setSelectedCase] = useState<TestCase | null>(null);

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
    test_suite_id: selectedSuite?.id || undefined,
    project_id: projectId || undefined,
    sprint_id: sprintId || undefined,
    milestone_id: milestoneId || undefined,
    project_module_id: moduleId || undefined,
  });

  const testCases = (data?.items ?? []) as TestCase[];
  const hasAnyScope = Boolean(projectId || sprintId || milestoneId || moduleId || selectedSuite);

  const activeSprintName = hierarchy.sprints.find((s) => s.id === sprintId)?.sprint_name;
  const activeMilestoneName = hierarchy.milestones.find((m) => m.id === milestoneId)?.milestone_name;
  const activeModuleName = hierarchy.modules.find((m) => m.id === moduleId)?.module_name;

  return (
    <Box sx={{ flex: 1, minWidth: 0, display: 'grid', gap: 2.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1.5 }}>
        <Box>
          <Typography sx={{ fontWeight: 600, fontSize: 18 }}>
            {selectedSuite ? selectedSuite.name : activeModuleName || activeSprintName || activeMilestoneName || selectedProject?.name || 'All Test Cases'}
          </Typography>
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
            {selectedSuite?.description || 'Filter by Project, Sprint/Milestone, Module, or Suite to organize specifications'}
          </Typography>
        </Box>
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

      {/* Cascading Scope Filters & Active Scope Chips */}
      {hasAnyScope && (
        <Card sx={{ p: 1.75 }}>
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
              {projectId && (
                isWaterfall ? (
                  <FormControl size="small" sx={{ minWidth: 180 }}>
                    <InputLabel>Milestone</InputLabel>
                    <Select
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
                  <FormControl size="small" sx={{ minWidth: 180 }}>
                    <InputLabel>Sprint</InputLabel>
                    <Select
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
                )
              )}

              {projectId && (
                <FormControl size="small" sx={{ minWidth: 180 }}>
                  <InputLabel>Module</InputLabel>
                  <Select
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
              )}

              {selectedSuite && (
                <Chip
                  size="small"
                  label={`Suite: ${selectedSuite.name}`}
                  color="secondary"
                  variant="outlined"
                />
              )}
            </Box>

            {onClearScope && (
              <MuiButton
                size="small"
                color="inherit"
                startIcon={<ClearIcon fontSize="small" />}
                onClick={onClearScope}
                sx={{ textTransform: 'none', fontSize: 12 }}
              >
                Clear Scope
              </MuiButton>
            )}
          </Box>
        </Card>
      )}

      <Card sx={{ position: 'relative', overflow: 'hidden' }}>
        {isLoading && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2 }} />}
        <TableContainer>
          <Table sx={{ minWidth: 760 }}>
            <TableHead>
              <TableRow>
                <TableCell sx={{ py: 1.5, fontSize: 11.5, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Title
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
                  <TableCell colSpan={6} sx={{ borderBottom: 0 }}>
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
                  return (
                    <TableRow
                      key={tc.id}
                      hover
                      onClick={() => setSelectedCase(tc)}
                      sx={{ cursor: 'pointer', '&:last-child td': { borderBottom: 0 } }}
                    >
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

      {canCreateCase && (
        <CreateTestCaseModal
          suiteId={selectedSuite?.id}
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
