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
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import PageHeader from '@/components/layout/PageHeader/PageHeader';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import TestCasesPanel from './TestCasesPanel';
import TestRunsPanel from './TestRunsPanel';
import { useProjects } from '@/features/admin/projects/hooks/useProjects';
import type { TestRun } from '../types/test-management.types';

type TestTab = 'cases' | 'runs';

export default function TestManagementView() {
  const { canAny } = useTenantPermissions();
  const canViewCases = canAny(PERMISSIONS.testCasesView);
  const canViewRuns = canAny(PERMISSIONS.testRunsView);

  const [tab, setTab] = useState<TestTab>('cases');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [selectedSprintId, setSelectedSprintId] = useState<string>('');
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string>('');
  const [selectedModuleId, setSelectedModuleId] = useState<string>('');
  const [pendingOpenedRun, setPendingOpenedRun] = useState<TestRun | null>(null);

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

  const handleSelectProject = (nextProjectId: string) => {
    setSelectedProjectId(nextProjectId);
    setSelectedSprintId('');
    setSelectedMilestoneId('');
    setSelectedModuleId('');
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

  const handleSelectModule = (nextModuleId: string) => {
    setSelectedModuleId(nextModuleId);
  };

  const handleClearScope = () => {
    setSelectedProjectId('');
    setSelectedSprintId('');
    setSelectedMilestoneId('');
    setSelectedModuleId('');
  };

  const handleRunCreatedFromCases = (run: TestRun) => {
    if (canViewRuns) {
      setPendingOpenedRun(run);
      setTab('runs');
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title="Test Management"
        subtitle="Manage test cases by project sprint & module, execution runs, and defects"
        action={
          resolvedTab === 'runs' && canViewRuns ? (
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
          ) : undefined
        }
      />

      <Box sx={{ borderBottom: '1px solid', borderColor: 'divider', mb: 3 }}>
        <Tabs value={resolvedTab} onChange={(_, v) => setTab(v as TestTab)}>
          {canViewCases && <Tab value="cases" label="Test Cases" sx={{ fontSize: 14, fontWeight: 500 }} />}
          {canViewRuns && <Tab value="runs" label="Test Runs & Execution" sx={{ fontSize: 14, fontWeight: 500 }} />}
        </Tabs>
      </Box>

      {resolvedTab === 'cases' && canViewCases && (
        <TestCasesPanel
          projects={projects}
          projectId={selectedProjectId || undefined}
          sprintId={selectedSprintId || undefined}
          milestoneId={selectedMilestoneId || undefined}
          moduleId={selectedModuleId || undefined}
          onProjectChange={handleSelectProject}
          onSprintChange={handleSelectSprint}
          onMilestoneChange={handleSelectMilestone}
          onModuleChange={handleSelectModule}
          onClearScope={handleClearScope}
          onRunCreated={handleRunCreatedFromCases}
        />
      )}

      {resolvedTab === 'runs' && canViewRuns && (
        <TestRunsPanel
          projects={projects}
          projectId={selectedProjectId || undefined}
          initialSelectedRun={pendingOpenedRun}
          onConsumeInitialRun={() => setPendingOpenedRun(null)}
        />
      )}
    </PageContainer>
  );
}
