'use client';

import { useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import MuiButton from '@mui/material/Button';
import AddIcon from '@mui/icons-material/Add';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import PageHeader from '@/components/layout/PageHeader/PageHeader';
import Pagination from '@/components/data-display/Pagination/Pagination';
import ListToolbar from '@/components/data-display/ListToolbar/ListToolbar';
import Button from '@/components/ui/Button/Button';
import { usePagedList } from '@/hooks/usePagedList';
import { useProjects } from '../hooks/useProjects';
import { PROJECT_STATUS_OPTIONS, type Project, type ProjectStatusFilter } from '../types/projects.types';
import ProjectsTable from './ProjectsTable';
import CreateProjectModal from './CreateProjectModal';
import ProjectDetailDrawer from './ProjectDetailDrawer';

const STATUS_FILTER_OPTIONS = [{ value: 'all', label: 'All Statuses' }, ...PROJECT_STATUS_OPTIONS];

export default function ProjectsView() {
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const list = usePagedList({ status: 'all' });

  const { data, isFetching, isError, refetch } = useProjects({
    page: list.page,
    limit: list.pageSize,
    search: list.debouncedSearch,
    status: list.filters.status as ProjectStatusFilter,
  });

  return (
    <PageContainer>
      <PageHeader
        title="Projects"
        subtitle="Create and manage your organization's projects"
        action={
          <Button startIcon={<AddIcon />} onClick={() => setCreateOpen(true)} sx={{ py: 1, px: 2.5, fontSize: 14 }}>
            Create Project
          </Button>
        }
      />

      <Box sx={{ display: 'grid', gap: 3 }}>
        <ListToolbar
          search={list.search}
          onSearchChange={list.setSearch}
          searchPlaceholder="Search by name, key or description..."
          filters={[
            {
              key: 'status',
              value: list.filters.status,
              onChange: (v) => list.setFilter('status', v),
              options: STATUS_FILTER_OPTIONS,
            },
          ]}
        />

        {isError && (
          <Alert
            severity="error"
            action={
              <MuiButton color="inherit" size="small" onClick={() => refetch()}>
                Retry
              </MuiButton>
            }
          >
            Could not load projects.
          </Alert>
        )}

        <Box>
          <ProjectsTable
            projects={data?.items ?? []}
            loading={isFetching}
            onSelectProject={(p) => setSelectedProject(p)}
          />
          <Pagination
            page={list.page}
            pageSize={list.pageSize}
            total={data?.total ?? 0}
            onPageChange={list.setPage}
            onPageSizeChange={list.setPageSize}
          />
        </Box>
      </Box>

      <CreateProjectModal open={createOpen} onClose={() => setCreateOpen(false)} />
      <ProjectDetailDrawer
        project={selectedProject}
        open={Boolean(selectedProject)}
        onClose={() => setSelectedProject(null)}
      />
    </PageContainer>
  );
}