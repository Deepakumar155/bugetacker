'use client';

import { useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import MuiButton from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Typography from '@mui/material/Typography';
import AddIcon from '@mui/icons-material/Add';
import PageContainer from '@/components/layout/PageContainer/PageContainer';
import PageHeader from '@/components/layout/PageHeader/PageHeader';
import Pagination from '@/components/data-display/Pagination/Pagination';
import ListToolbar from '@/components/data-display/ListToolbar/ListToolbar';
import Button from '@/components/ui/Button/Button';
import { useToast } from '@/components/feedback/Toast/Toast';
import { getErrorMessage } from '@/lib/api-error';
import { usePagedList } from '@/hooks/usePagedList';
import { useTenantPermissions } from '@/features/admin/auth/hooks/useTenantPermissions';
import { PERMISSIONS } from '@/lib/permissions';
import { useProjects } from '../hooks/useProjects';
import { useDeleteProject } from '../hooks/useDeleteProject';
import { PROJECT_STATUS_OPTIONS, type Project, type ProjectStatusFilter } from '../types/projects.types';
import ProjectsTable from './ProjectsTable';
import CreateProjectModal from './CreateProjectModal';
import EditProjectModal from './EditProjectModal';
import ProjectDetailDrawer from './ProjectDetailDrawer';

const STATUS_FILTER_OPTIONS = [{ value: 'all', label: 'All Statuses' }, ...PROJECT_STATUS_OPTIONS];

export default function ProjectsView() {
  const toast = useToast();
  const { canAny } = useTenantPermissions();
  const canCreate = canAny(PERMISSIONS.projectsCreate);
  const canEdit = canAny(PERMISSIONS.projectsUpdate);
  const canDelete = canAny(PERMISSIONS.projectsDelete);
  const canReadIssues = canAny(PERMISSIONS.issuesView);
  const canReadTests = canAny(PERMISSIONS.testCasesView);

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [deletingProject, setDeletingProject] = useState<Project | null>(null);
  const list = usePagedList({ status: 'all' });

  const { data, isFetching, isError, refetch } = useProjects({
    page: list.page,
    limit: list.pageSize,
    search: list.debouncedSearch,
    status: list.filters.status as ProjectStatusFilter,
  });
  const deleteMutation = useDeleteProject();

  const activeProject = selectedProject
    ? (data?.items.find((p) => p.id === selectedProject.id) ?? selectedProject)
    : null;

  const confirmDelete = () => {
    if (!deletingProject) return;
    deleteMutation.mutate(deletingProject.id, {
      onSuccess: () => {
        toast.success(`Project "${deletingProject.name}" deleted`);
        if (selectedProject?.id === deletingProject.id) {
          setSelectedProject(null);
        }
        setDeletingProject(null);
      },
      onError: (e) => {
        toast.error(getErrorMessage(e));
        setDeletingProject(null);
      },
    });
  };

  return (
    <PageContainer>
      <PageHeader
        title="Projects"
        subtitle="Create and manage your organization's projects"
        action={
          canCreate ? (
            <Button startIcon={<AddIcon />} onClick={() => setCreateOpen(true)} sx={{ py: 1, px: 2.5, fontSize: 14 }}>
              Create Project
            </Button>
          ) : undefined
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
            onEditProject={canEdit ? (p) => setEditingProject(p) : undefined}
            onDeleteProject={canDelete ? (p) => setDeletingProject(p) : undefined}
            showBugsCount={canReadIssues}
            showTestsCount={canReadTests}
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

      {canCreate && <CreateProjectModal open={createOpen} onClose={() => setCreateOpen(false)} />}
      {canEdit && (
        <EditProjectModal
          open={Boolean(editingProject)}
          project={editingProject}
          onClose={() => setEditingProject(null)}
          onUpdated={(updated) => {
            if (updated && selectedProject?.id === updated.id) {
              setSelectedProject(updated);
            }
          }}
        />
      )}
      <ProjectDetailDrawer
        project={activeProject}
        open={Boolean(activeProject)}
        onClose={() => setSelectedProject(null)}
        onEditProject={canEdit ? (p) => setEditingProject(p) : undefined}
      />

      <Dialog open={Boolean(deletingProject)} onClose={() => setDeletingProject(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700, fontSize: 16 }}>Delete Project</DialogTitle>
        <DialogContent>
          <Typography sx={{ fontSize: 13.5, color: 'text.secondary' }}>
            Delete project <strong>{deletingProject?.name}</strong>? This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <MuiButton size="small" onClick={() => setDeletingProject(null)}>
            Cancel
          </MuiButton>
          <MuiButton
            size="small"
            color="error"
            variant="contained"
            disabled={deleteMutation.isPending}
            onClick={confirmDelete}
          >
            {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
          </MuiButton>
        </DialogActions>
      </Dialog>
    </PageContainer>
  );
}