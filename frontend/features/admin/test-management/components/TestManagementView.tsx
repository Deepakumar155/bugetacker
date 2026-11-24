'use client';

import { useState, useEffect } from 'react';
import Box from '@mui/material/Box';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import Typography from '@mui/material/Typography';
import FormControl from '@mui/material/FormControl';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import Chip from '@mui/material/Chip';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import CircularProgress from '@mui/material/CircularProgress';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import AccountTreeOutlinedIcon from '@mui/icons-material/AccountTreeOutlined';
import SprintOutlinedIcon from '@mui/icons-material/DirectionsRunOutlined';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import ViewModuleOutlinedIcon from '@mui/icons-material/ViewModuleOutlined';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import PageHeader from '@/components/layout/PageHeader/PageHeader';
import Card from '@/components/ui/Card/Card';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import SuiteTree from './SuiteTree';
import TestCasesPanel from './TestCasesPanel';
import TestRunsPanel from './TestRunsPanel';
import { useProjects } from '@/features/admin/projects/hooks/useProjects';
import { useProjectHierarchy, isWaterfallMethodology } from '../hooks/useProjectHierarchy';
import type { TestSuite } from '../types/test-management.types';

type TestTab = 'cases' | 'runs';

export default function TestManagementView() {
  const { canAny } = useTenantPermissions();
  const canViewCases = canAny(PERMISSIONS.testCasesView);
  const canViewRuns = canAny(PERMISSIONS.testRunsView);

  const [tab, setTab] = useState<TestTab>('cases');
  const [selectedSuite, setSelectedSuite] = useState<TestSuite | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [selectedSprintId, setSelectedSprintId] = useState<string>('');
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string>('');
  const [selectedModuleId, setSelectedModuleId] = useState<string>('');

  const resolvedTab: TestTab =
    tab === 'cases' && !canViewCases && canViewRuns
      ? 'runs'
      : tab === 'runs' && !canViewRuns && canViewCases
        ? 'cases'
        : tab;

  useEffect(() => {
    if (resolvedTab !== tab) setTab(resolvedTab);
  }, [resolvedTab, tab]);

  const { data: projectsData } = useProjects(
    { page: 1, limit: 100, search: '', status: 'all' },
    { enabled: canViewCases || canViewRuns },
  );
  const projects = projectsData?.items ?? [];
  const selectedProject = projects.find((p) => p.id === selectedProjectId);

  const hierarchy = useProjectHierarchy(selectedProjectId || undefined, {
    enabled: canViewCases && Boolean(selectedProjectId),
  });

  const handleSelectProject = (nextProjectId: string) => {
    setSelectedProjectId(nextProjectId);
    setSelectedSprintId('');
    setSelectedMilestoneId('');
    setSelectedModuleId('');
    setSelectedSuite(null);
  };

  const handleSelectSprint = (nextSprintId: string) => {
    setSelectedSprintId(nextSprintId);
    setSelectedMilestoneId('');
    setSelectedModuleId('');
  };

  const handleSelectMilestone = (nextMilestoneId: string) => {
    setSelectedMilestoneId(nextMilestoneId);
    setSelectedSprintId('');
    setSelectedModuleId('');
  };

  const handleSelectModule = (
    nextModuleId: string,
    scope?: { kind: 'sprint' | 'milestone'; id: string },
  ) => {
    if (scope?.kind === 'sprint') {
      setSelectedSprintId(scope.id);
      setSelectedMilestoneId('');
    } else if (scope?.kind === 'milestone') {
      setSelectedMilestoneId(scope.id);
      setSelectedSprintId('');
    }
    setSelectedModuleId(nextModuleId);
  };

  const handleClearScope = () => {
    setSelectedProjectId('');
    setSelectedSprintId('');
    setSelectedMilestoneId('');
    setSelectedModuleId('');
    setSelectedSuite(null);
  };

  return (
    <PageContainer>
      <PageHeader
        title="Test Management"
        subtitle="Manage test suites, test cases by project sprint & module, execution runs, and defects"
        action={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', px: 1.5, py: 0.5, borderRadius: '8px' }}>
              <FolderOpenOutlinedIcon sx={{ fontSize: 18, color: 'primary.main' }} />
              <Typography sx={{ fontSize: 13, fontWeight: 500, color: 'text.secondary' }}>Project Scope:</Typography>
              <FormControl size="small" variant="standard" sx={{ minWidth: 160 }}>
                <Select
                  value={selectedProjectId}
                  onChange={(e) => handleSelectProject(e.target.value as string)}
                  disableUnderline
                  sx={{ fontSize: 13, fontWeight: 600 }}
                >
                  <MenuItem value="">
                    <em>All Projects</em>
                  </MenuItem>
                  {projects.map((p) => (
                    <MenuItem key={p.id} value={p.id}>
                      {p.name} {p.key ? `(${p.key})` : ''}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              {selectedProject && (
                <Chip
                  size="small"
                  label={selectedProject.key || 'ACTIVE'}
                  color="primary"
                  variant="outlined"
                  sx={{ height: 20, fontSize: 10, fontWeight: 700 }}
                />
              )}
            </Box>
          </Box>
        }
      />

      <Box sx={{ borderBottom: '1px solid', borderColor: 'divider', mb: 3 }}>
        <Tabs value={resolvedTab} onChange={(_, v) => setTab(v as TestTab)}>
          {canViewCases && <Tab value="cases" label="Test Cases & Suites" sx={{ fontSize: 14, fontWeight: 500 }} />}
          {canViewRuns && <Tab value="runs" label="Test Runs & Execution" sx={{ fontSize: 14, fontWeight: 500 }} />}
        </Tabs>
      </Box>

      {resolvedTab === 'cases' && canViewCases && (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '290px 1fr' }, gap: 3, alignItems: 'start' }}>
          <Box sx={{ display: 'grid', gap: 2.5 }}>
            {/* Hierarchy Navigation Tree: Project -> Sprint/Milestone -> Module */}
            <Card sx={{ p: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1, px: 1 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                  <AccountTreeOutlinedIcon sx={{ fontSize: 16, color: 'primary.main' }} />
                  <Typography sx={{ fontWeight: 600, fontSize: 14 }}>Project Structure</Typography>
                </Box>
                {(selectedProjectId || selectedSuite) && (
                  <Button
                    size="small"
                    onClick={handleClearScope}
                    sx={{ fontSize: 11, minWidth: 'auto', px: 1, py: 0.25, textTransform: 'none' }}
                  >
                    Clear
                  </Button>
                )}
              </Box>

              <List dense disablePadding>
                <ListItemButton
                  selected={!selectedProjectId && !selectedSuite}
                  onClick={handleClearScope}
                  sx={{ py: 0.65, px: 1.5, borderRadius: 1, mb: 0.5 }}
                >
                  <LayersOutlinedIcon sx={{ fontSize: 16, mr: 1, color: 'text.secondary' }} />
                  <ListItemText
                    primary="All Test Cases"
                    slotProps={{ primary: { sx: { fontSize: 13, fontWeight: !selectedProjectId && !selectedSuite ? 600 : 400 } } }}
                  />
                </ListItemButton>

                {projects.map((proj) => {
                  const isSelectedProj = selectedProjectId === proj.id;
                  const pWaterfall = isWaterfallMethodology(proj.methodology_name);
                  const containers = pWaterfall ? hierarchy.milestones : hierarchy.sprints;

                  return (
                    <Box key={proj.id}>
                      <ListItemButton
                        selected={isSelectedProj && !selectedSprintId && !selectedMilestoneId && !selectedModuleId}
                        onClick={() => handleSelectProject(proj.id)}
                        sx={{ py: 0.65, px: 1.5, borderRadius: 1 }}
                      >
                        <FolderOpenOutlinedIcon
                          sx={{
                            fontSize: 16,
                            mr: 1,
                            color: isSelectedProj ? 'primary.main' : 'text.secondary',
                          }}
                        />
                        <ListItemText
                          primary={proj.name}
                          slotProps={{
                            primary: {
                              sx: {
                                fontSize: 13,
                                fontWeight: isSelectedProj ? 600 : 400,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              },
                            },
                          }}
                        />
                      </ListItemButton>

                      {isSelectedProj && (
                        <Collapse in={isSelectedProj}>
                          {hierarchy.isLoading ? (
                            <Box sx={{ display: 'flex', justifyContent: 'center', py: 1.5 }}>
                              <CircularProgress size={16} />
                            </Box>
                          ) : containers.length === 0 ? (
                            <Typography sx={{ pl: 4.5, py: 0.5, fontSize: 12, color: 'text.secondary', fontStyle: 'italic' }}>
                              No {pWaterfall ? 'milestones' : 'sprints'} yet
                            </Typography>
                          ) : (
                            containers.map((item) => {
                              const itemLabel = pWaterfall
                                ? (item as typeof hierarchy.milestones[number]).milestone_name
                                : (item as typeof hierarchy.sprints[number]).sprint_name;
                              const isSelectedContainer = pWaterfall
                                ? selectedMilestoneId === item.id && !selectedModuleId
                                : selectedSprintId === item.id && !selectedModuleId;
                              const nestedModules = hierarchy.modules.filter((m) =>
                                pWaterfall ? m.milestone_id === item.id : m.sprint_id === item.id,
                              );

                              return (
                                <Box key={item.id}>
                                  <ListItemButton
                                    selected={isSelectedContainer}
                                    onClick={() =>
                                      pWaterfall
                                        ? handleSelectMilestone(item.id)
                                        : handleSelectSprint(item.id)
                                    }
                                    sx={{ pl: 3.5, pr: 1, py: 0.5, borderRadius: 1 }}
                                  >
                                    {pWaterfall ? (
                                      <FlagOutlinedIcon sx={{ fontSize: 14, mr: 0.85, color: 'info.main' }} />
                                    ) : (
                                      <SprintOutlinedIcon sx={{ fontSize: 14, mr: 0.85, color: 'primary.main' }} />
                                    )}
                                    <ListItemText
                                      primary={itemLabel}
                                      slotProps={{
                                        primary: {
                                          sx: {
                                            fontSize: 12.5,
                                            fontWeight: isSelectedContainer ? 600 : 400,
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                            whiteSpace: 'nowrap',
                                          },
                                        },
                                      }}
                                    />
                                  </ListItemButton>

                                  {nestedModules.map((mod) => {
                                    const isSelectedMod = selectedModuleId === mod.id;
                                    return (
                                      <ListItemButton
                                        key={mod.id}
                                        selected={isSelectedMod}
                                        onClick={() =>
                                          handleSelectModule(mod.id, {
                                            kind: pWaterfall ? 'milestone' : 'sprint',
                                            id: item.id,
                                          })
                                        }
                                        sx={{ pl: 5.5, pr: 1, py: 0.45, borderRadius: 1 }}
                                      >
                                        <ViewModuleOutlinedIcon sx={{ fontSize: 13.5, mr: 0.85, color: 'text.secondary' }} />
                                        <ListItemText
                                          primary={mod.module_name}
                                          slotProps={{
                                            primary: {
                                              sx: {
                                                fontSize: 12,
                                                fontWeight: isSelectedMod ? 600 : 400,
                                                overflow: 'hidden',
                                                textOverflow: 'ellipsis',
                                                whiteSpace: 'nowrap',
                                              },
                                            },
                                          }}
                                        />
                                      </ListItemButton>
                                    );
                                  })}
                                </Box>
                              );
                            })
                          )}
                        </Collapse>
                      )}
                    </Box>
                  );
                })}
              </List>
            </Card>

            {/* Test Suites Card */}
            <Card sx={{ p: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5, px: 1 }}>
                <Typography sx={{ fontWeight: 600, fontSize: 14 }}>Test Suites</Typography>
                {selectedSuite && (
                  <Button
                    size="small"
                    onClick={() => setSelectedSuite(null)}
                    sx={{ fontSize: 11, minWidth: 'auto', px: 1, py: 0.25, textTransform: 'none' }}
                  >
                    All
                  </Button>
                )}
              </Box>
              <SuiteTree
                projectId={selectedProjectId || undefined}
                selectedId={selectedSuite?.id ?? null}
                onSelect={(suite) =>
                  setSelectedSuite((prev) => (prev?.id === suite.id ? null : suite))
                }
              />
            </Card>
          </Box>

          <TestCasesPanel
            projects={projects}
            projectId={selectedProjectId || undefined}
            sprintId={selectedSprintId || undefined}
            milestoneId={selectedMilestoneId || undefined}
            moduleId={selectedModuleId || undefined}
            selectedSuite={selectedSuite}
            onProjectChange={handleSelectProject}
            onSprintChange={handleSelectSprint}
            onMilestoneChange={handleSelectMilestone}
            onModuleChange={(id) => handleSelectModule(id)}
            onClearScope={handleClearScope}
          />
        </Box>
      )}

      {resolvedTab === 'runs' && canViewRuns && <TestRunsPanel projectId={selectedProjectId || undefined} />}
    </PageContainer>
  );
}
