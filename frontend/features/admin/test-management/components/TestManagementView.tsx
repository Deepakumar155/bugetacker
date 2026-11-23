'use client';

import { useState } from 'react';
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
import Card from '@/components/ui/Card/Card';
import SuiteTree from './SuiteTree';
import TestCasesPanel from './TestCasesPanel';
import TestRunsPanel from './TestRunsPanel';
import { useProjects } from '@/features/admin/projects/hooks/useProjects';
import type { TestSuite } from '../types/test-management.types';

export default function TestManagementView() {
  const [tab, setTab] = useState(0);
  const [selectedSuite, setSelectedSuite] = useState<TestSuite | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');

  const { data: projectsData } = useProjects({ page: 1, limit: 100, search: '', status: 'all' });
  const projects = projectsData?.items ?? [];
  const selectedProject = projects.find((p) => p.id === selectedProjectId);

  return (
    <PageContainer>
      <PageHeader
        title="Test Management"
        subtitle="Manage test suites, test cases, execution runs, and defect tracking"
        action={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', px: 1.5, py: 0.5, borderRadius: '8px' }}>
              <FolderOpenOutlinedIcon sx={{ fontSize: 18, color: 'primary.main' }} />
              <Typography sx={{ fontSize: 13, fontWeight: 500, color: 'text.secondary' }}>Project Scope:</Typography>
              <FormControl size="small" variant="standard" sx={{ minWidth: 160 }}>
                <Select
                  value={selectedProjectId}
                  onChange={(e) => {
                    setSelectedProjectId(e.target.value as string);
                    setSelectedSuite(null);
                  }}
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
        <Tabs value={tab} onChange={(_, v) => setTab(v)}>
          <Tab label="Test Cases & Suites" sx={{ fontSize: 14, fontWeight: 500 }} />
          <Tab label="Test Runs & Execution" sx={{ fontSize: 14, fontWeight: 500 }} />
        </Tabs>
      </Box>

      {tab === 0 && (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '280px 1fr' }, gap: 3, alignItems: 'start' }}>
          <Card sx={{ p: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5, px: 1 }}>
              <Typography sx={{ fontWeight: 600, fontSize: 14 }}>Test Suites</Typography>
            </Box>
            <SuiteTree
              projectId={selectedProjectId || undefined}
              selectedId={selectedSuite?.id ?? null}
              onSelect={(suite) => setSelectedSuite(suite)}
            />
          </Card>

          <TestCasesPanel
            projectId={selectedProjectId || undefined}
            selectedSuite={selectedSuite}
          />
        </Box>
      )}

      {tab === 1 && <TestRunsPanel projectId={selectedProjectId || undefined} />}
    </PageContainer>
  );
}
